const SUPABASE_URL = 'https://' + 'snawexvsgtzdkugjxuwd' + '.supabase.co';
// ВСТАВЬТЕ ВАШ КЛЮЧ НИЖЕ:
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNuYXdleHZzZ3R6ZGt1Z2p4dXdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDA1MzMsImV4cCI6MjExMjIxNjUzM30.G9rMq6HI9LghVHoNfMO3IRGADQ0ZAGtGGONZBxcIaGw';

let supabaseClient;
let currentProfile = null;

// Загрузка SDK
const sdkScript = document.createElement('script');
sdkScript.src = 'https://' + 'cdn.jsdelivr.net' + '/npm/' + '@supabase/supabase-js@2';
sdkScript.onload = () => {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    initApp();
};
document.head.appendChild(sdkScript);

function initApp() {
    // Ставим сегодняшнюю дату по умолчанию
    document.getElementById('lesson-date').valueAsDate = new Date();

    supabaseClient.auth.onAuthStateChange(async (event, session) => {
        const authSection = document.getElementById('auth-section');
        const appSection = document.getElementById('app-section');

        if (session) {
            authSection.classList.add('hidden');
            appSection.classList.remove('hidden');
            await loadUserProfile(session.user);
        } else {
            authSection.classList.remove('hidden');
            appSection.classList.add('hidden');
            currentProfile = null;
        }
    });
}

// Регистрация с созданием профиля
async function signUp() {
    const fullName = document.getElementById('full-name').value.trim();
    const role = document.getElementById('role-select').value;
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const msg = document.getElementById('auth-msg');

    if (!fullName) {
        msg.innerText = 'Введите ваше ФИО для регистрации!';
        return;
    }

    const { data, error } = await supabaseClient.auth.signUp({ email, password });
    if (error) {
        msg.innerText = 'Ошибка: ' + error.message;
        return;
    }

    if (data.user) {
        await supabaseClient.from('profiles').insert([
            { id: data.user.id, email: email, full_name: fullName, role: role }
        ]);
        msg.innerText = 'Аккаунт создан! Нажмите «Войти».';
    }
}

// Вход
async function signIn() {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const msg = document.getElementById('auth-msg');

    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) msg.innerText = 'Ошибка: ' + error.message;
}

async function signOut() {
    await supabaseClient.auth.signOut();
}

// Загрузка профиля и настройка интерфейса под роль
async function loadUserProfile(user) {
    let { data: profile } = await supabaseClient
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

    // Если аккаунт был создан до обновления базы — создаем профиль студента
    if (!profile) {
        const { data: newProfile } = await supabaseClient
            .from('profiles')
            .insert([{ id: user.id, email: user.email, full_name: user.email, role: 'student' }])
            .select()
            .single();
        profile = newProfile;
    }

    currentProfile = profile;
    document.getElementById('user-title').innerText = profile.full_name;

    const badge = document.getElementById('user-role-badge');
    const teacherPanel = document.getElementById('teacher-panel');
    const studentStats = document.getElementById('student-stats');

    if (profile.role === 'teacher') {
        badge.innerText = 'Учитель';
        badge.classList.add('teacher');
        teacherPanel.classList.remove('hidden');
        studentStats.classList.add('hidden');
        document.getElementById('list-title').innerText = 'Журнал выставленных оценок';
        await loadStudentsList();
    } else {
        badge.innerText = 'Студент';
        badge.classList.remove('teacher');
        teacherPanel.classList.add('hidden');
        studentStats.classList.remove('hidden');
        document.getElementById('list-title').innerText = 'Мои оценки';
    }

    await loadGrades();
}

// Загрузка списка студентов для выпадающего меню учителя
async function loadStudentsList() {
    const { data: students } = await supabaseClient
        .from('profiles')
        .select('id, full_name, email')
        .eq('role', 'student')
        .order('full_name');

    const select = document.getElementById('student-select');
    if (!students || !students.length) {
        select.innerHTML = '<option value="">Нет зарегистрированных студентов</option>';
        return;
    }

    select.innerHTML = students.map(s =>
        `<option value="${s.id}">${s.full_name} (${s.email})</option>`
    ).join('');
}

// Добавление оценки учителем
async function addGrade() {
    const studentId = document.getElementById('student-select').value;
    const subject = document.getElementById('subject').value.trim();
    const grade = document.getElementById('grade').value.trim();
    const lessonDate = document.getElementById('lesson-date').value;
    const comment = document.getElementById('comment').value.trim();

    if (!studentId) return alert('Выберите студента!');
    if (!subject || !grade) return alert('Заполните предмет и оценку!');

    const { error } = await supabaseClient.from('grades').insert([{
        student_id: studentId,
        teacher_id: currentProfile.id,
        subject,
        grade,
        lesson_date: lessonDate,
        comment
    }]);

    if (error) return alert('Ошибка: ' + error.message);

    document.getElementById('subject').value = '';
    document.getElementById('grade').value = '';
    document.getElementById('comment').value = '';
    loadGrades();
}

// Удаление оценки учителем
async function deleteGrade(id) {
    const { error } = await supabaseClient.from('grades').delete().eq('id', id);
    if (error) return alert('Ошибка удаления: ' + error.message);
    loadGrades();
}

// Загрузка оценок
async function loadGrades() {
    const { data, error } = await supabaseClient
        .from('grades')
        .select(`
            *,
            student:profiles!grades_student_id_fkey(full_name),
            teacher:profiles!grades_teacher_id_fkey(full_name)
        `)
        .order('lesson_date', { ascending: false })
        .order('created_at', { ascending: false });

    const list = document.getElementById('entries-list');
    if (error) {
        list.innerHTML = 'Ошибка загрузки: ' + error.message;
        return;
    }

    // Расчет среднего балла для студента
    if (currentProfile.role === 'student') {
        const numericGrades = data.map(g => parseFloat(g.grade)).filter(n => !isNaN(n));
        const avg = numericGrades.length
            ? (numericGrades.reduce((a, b) => a + b, 0) / numericGrades.length).toFixed(2)
            : '—';
        document.getElementById('avg-grade').innerText = avg;
    }

    if (!data.length) {
        list.innerHTML = 'Оценок пока нет.';
        return;
    }

    const isTeacher = currentProfile.role === 'teacher';

    list.innerHTML = data.map(item => {
        const isBad = item.grade === '2' || item.grade === '1' || item.grade.toLowerCase() === 'незачет';
        const personInfo = isTeacher
            ? `Студент: <strong>${item.student?.full_name || 'Неизвестно'}</strong>`
            : `Преподаватель: ${item.teacher?.full_name || 'Учитель'}`;

        return `
            <div class="entry">
                <div>
                    <strong>${item.subject}</strong> <span class="entry-meta">• ${item.lesson_date}</span>
                    <div class="entry-meta">${personInfo}</div>
                    ${item.comment ? `<div class="entry-meta">💬 ${item.comment}</div>` : ''}
                </div>
                <div style="display: flex; align-items: center;">
                    <span class="grade-pill ${isBad ? 'bad' : ''}">${item.grade}</span>
                    ${isTeacher ? `<button class="btn-delete" onclick="deleteGrade(${item.id})" title="Удалить">✕</button>` : ''}
                </div>
            </div>
        `;
    }).join('');
}
