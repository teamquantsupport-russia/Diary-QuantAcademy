const SUPABASE_URL = 'https://' + 'snawexvsgtzdkugjxuwd' + '.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNuYXdleHZzZ3R6ZGt1Z2p4dXdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDA1MzMsImV4cCI6MjExMjIxNjUzM30.G9rMq6HI9LghVHoNfMO3IRGADQ0ZAGtGGONZBxcIaGw';

let supabaseClient;
let currentProfile = null;
let allClasses = new Array();
let allSubjects = new Array();
let allSchedule = new Array();
let myNotifications = new Array();

const DAYS_NAMES = new Array('', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье');

const sdkScript = document.createElement('script');
sdkScript.src = 'https://' + 'cdn.jsdelivr.net' + '/npm/' + '@supabase/supabase-js@2';
sdkScript.onload = () => {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    initSchedulePage();
};
document.head.appendChild(sdkScript);

function initSchedulePage() {
    if (localStorage.getItem('qa_dark_theme') === '1') {
        document.body.classList.add('dark-theme');
        const tBtn = document.getElementById('theme-toggle-btn');
        if (tBtn) tBtn.textContent = '☀️';
    }
    updatePushButtonVisibility();

    supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if (!session) {
            window.location.href = 'index.html';
            return;
        }
        document.getElementById('loading-box').classList.add('hidden');
        document.getElementById('sch-app').classList.remove('hidden');
        await loadSchContext(session.user);
    });
}

function toggleTheme() {
    const isDark = document.body.classList.toggle('dark-theme');
    localStorage.setItem('qa_dark_theme', isDark ? '1' : '0');
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) btn.textContent = isDark ? '☀️' : '🌙';
}

async function signOutSch() {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
}

function isStaff() {
    return currentProfile && (currentProfile.role === 'teacher' || currentProfile.role === 'director');
}

async function loadSchContext(user) {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('id', user.id).single();
    if (!profile) {
        window.location.href = 'index.html';
        return;
    }
    currentProfile = profile;

    const { data: classesData } = await supabaseClient.from('classes').select('*').order('name');
    const { data: subjectsData } = await supabaseClient.from('subjects').select('*').order('id');
    allClasses = classesData || new Array();
    allSubjects = subjectsData || new Array();

    document.getElementById('sch-user-title').textContent = profile.full_name;
    const badge = document.getElementById('sch-role-badge');
    badge.className = 'badge ' + profile.role;
    badge.textContent = profile.role === 'director' ? 'Директор' : (profile.role === 'teacher' ? 'Учитель' : 'Студент');

    const classBadge = document.getElementById('sch-class-badge');
    const userCls = allClasses.find(c => c.id === profile.class_id);

    if (isStaff()) {
        document.getElementById('sch-staff-bar').classList.remove('hidden');
        document.getElementById('sch-add-card').classList.remove('hidden');
        document.getElementById('sch-teacher').value = profile.full_name;
        classBadge.classList.add('hidden');

        const classSel = document.getElementById('sch-class-select');
        classSel.innerHTML = '';
        allClasses.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name;
            classSel.appendChild(opt);
        });
    } else {
        document.getElementById('sch-staff-bar').classList.add('hidden');
        document.getElementById('sch-add-card').classList.add('hidden');
        if (userCls) {
            classBadge.textContent = userCls.name;
            classBadge.classList.remove('hidden');
        }
    }

    updateSchSubjects();
    await refreshSchedule();
    await loadNotifications();
    subscribeRealtimeNotifications();
}

function getActiveClassId() {
    if (isStaff()) {
        return parseInt(document.getElementById('sch-class-select').value, 10);
    }
    return currentProfile.class_id;
}

function onSchClassChange() {
    updateSchSubjects();
    renderScheduleGrid();
}

function updateSchSubjects() {
    const classId = getActiveClassId();
    const sel = document.getElementById('sch-subject');
    if (!sel) return;

    const filtered = allSubjects.filter(s => s.class_id === classId);
    sel.innerHTML = '';
    if (!filtered.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Нет предметов у этой группы';
        sel.appendChild(opt);
        return;
    }
    filtered.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.name;
        opt.textContent = s.name;
        sel.appendChild(opt);
    });
}

async function notifyClassAboutSchedule(classId, textBody) {
    const { data: students } = await supabaseClient
        .from('profiles')
        .select('id')
        .eq('role', 'student')
        .eq('class_id', classId);

    if (!students || !students.length) return;
    const rows = students.map(st => ({
        user_id: st.id,
        title: 'Изменение в расписании',
        body: textBody,
        link_url: 'schedule.html'
    }));
    await supabaseClient.from('notifications').insert(rows);
}

async function addScheduleItem() {
    const classId = getActiveClassId();
    const dayOfWeek = parseInt(document.getElementById('sch-day').value, 10);
    const lessonNum = parseInt(document.getElementById('sch-num').value, 10) || 1;
    const timeRange = document.getElementById('sch-time').value.trim();
    const subject = document.getElementById('sch-subject').value;
    const roomOrLink = document.getElementById('sch-room').value.trim();
    const teacherName = document.getElementById('sch-teacher').value.trim();

    if (!classId || !subject || !timeRange) {
        return alert('Выберите группу, предмет и укажите время урока!');
    }

    const { error } = await supabaseClient.from('schedule').insert(new Array({
        class_id: classId,
        day_of_week: dayOfWeek,
        lesson_num: lessonNum,
        time_range: timeRange,
        subject: subject,
        room_or_link: roomOrLink || null,
        teacher_name: teacherName || null
    }));

    if (error) return alert('Ошибка: ' + error.message);

    await notifyClassAboutSchedule(
        classId,
        DAYS_NAMES.at(dayOfWeek) + ': добавлен урок «' + subject + '» (' + timeRange + ')'
    );

    document.getElementById('sch-time').value = '';
    document.getElementById('sch-room').value = '';
    await refreshSchedule();
}

async function deleteScheduleItem(id, classId, dayOfWeek, subject) {
    if (!confirm('Удалить этот урок из расписания?')) return;
    await supabaseClient.from('schedule').delete().eq('id', id);

    await notifyClassAboutSchedule(
        classId,
        DAYS_NAMES.at(dayOfWeek) + ': отменён/удалён урок «' + subject + '»'
    );

    await refreshSchedule();
}

async function refreshSchedule() {
    const { data } = await supabaseClient
        .from('schedule')
        .select('*')
        .order('day_of_week', { ascending: true })
        .order('lesson_num', { ascending: true });

    allSchedule = data || new Array();
    renderScheduleGrid();
}

function renderScheduleGrid() {
    const container = document.getElementById('sch-grid-container');
    container.innerHTML = '';

    const classId = getActiveClassId();
    const classItems = allSchedule.filter(item => item.class_id === classId);

    const dayIndices = new Array(1, 2, 3, 4, 5, 6, 7);
    let hasAnyDay = false;

    dayIndices.forEach(dayIdx => {
        const dayLessons = classItems.filter(l => l.day_of_week === dayIdx);
        if (!dayLessons.length) return;
        hasAnyDay = true;

        const card = document.createElement('div');
        card.className = 'card';
        card.style.marginBottom = '0';

        const h3 = document.createElement('h3');
        h3.style.cssText = 'margin-bottom:12px; padding-bottom:6px; border-bottom:2px solid #2563eb; color:#1e40af;';
        if (document.body.classList.contains('dark-theme')) h3.style.color = '#93c5fd';
        h3.textContent = DAYS_NAMES.at(dayIdx);
        card.appendChild(h3);

        dayLessons.forEach(lesson => {
            const row = document.createElement('div');
            row.style.cssText = 'padding:10px; border-bottom:1px solid #e5e7eb; display:flex; justify-content:space-between; align-items:flex-start; gap:10px;';

            const info = document.createElement('div');

            const topLine = document.createElement('div');
            topLine.style.cssText = 'display:flex; align-items:center; gap:8px; flex-wrap:wrap;';

            const numBadge = document.createElement('span');
            numBadge.className = 'badge';
            numBadge.style.cssText = 'background:#fef08a; color:#111827;';
            numBadge.textContent = lesson.lesson_num + ' ур.';
            topLine.appendChild(numBadge);

            const timeSpan = document.createElement('span');
            timeSpan.style.cssText = 'font-size:13px; font-weight:700; color:#6b7280;';
            timeSpan.textContent = lesson.time_range;
            topLine.appendChild(timeSpan);

            info.appendChild(topLine);

            const subjDiv = document.createElement('div');
            subjDiv.style.cssText = 'font-size:16px; font-weight:700; margin-top:4px;';
            subjDiv.textContent = lesson.subject;
            info.appendChild(subjDiv);

            if (lesson.teacher_name) {
                const tDiv = document.createElement('div');
                tDiv.style.cssText = 'font-size:13px; color:#6b7280; margin-top:2px;';
                tDiv.textContent = 'Преподаватель: ' + lesson.teacher_name;
                info.appendChild(tDiv);
            }

            if (lesson.room_or_link) {
                const rDiv = document.createElement('div');
                rDiv.style.cssText = 'font-size:13px; margin-top:4px;';
                if (lesson.room_or_link.startsWith('http')) {
                    const a = document.createElement('a');
                    a.href = lesson.room_or_link;
                    a.target = '_blank';
                    a.style.cssText = 'color:#2563eb; font-weight:600; text-decoration:underline;';
                    a.textContent = 'Подключиться к онлайн-уроку ↗';
                    rDiv.appendChild(a);
                } else {
                    rDiv.style.fontWeight = '600';
                    rDiv.textContent = 'Место: ' + lesson.room_or_link;
                }
                info.appendChild(rDiv);
            }

            row.appendChild(info);

            if (isStaff()) {
                const delBtn = document.createElement('button');
                delBtn.textContent = '×';
                delBtn.title = 'Удалить урок';
                delBtn.style.cssText = 'background:#ef4444; padding:4px 9px; font-size:14px;';
                delBtn.onclick = () => deleteScheduleItem(lesson.id, lesson.class_id, lesson.day_of_week, lesson.subject);
                row.appendChild(delBtn);
            }

            card.appendChild(row);
        });

        container.appendChild(card);
    });

    if (!hasAnyDay) {
        const empty = document.createElement('div');
        empty.className = 'card';
        empty.style.color = '#6b7280';
        empty.textContent = 'Расписание для выбранной группы пока не заполнено.';
        container.appendChild(empty);
    }
}

// === СИСТЕМНЫЕ ПУШ-УВЕДОМЛЕНИЯ + КОЛОКОЛЬЧИК ===
function updatePushButtonVisibility() {
    const btn = document.getElementById('btn-push-perm');
    if (!btn) return;
    if (!('Notification' in window) || Notification.permission === 'granted') {
        btn.classList.add('hidden');
    }
}

async function requestBrowserPushPermission() {
    if (!('Notification' in window)) {
        return alert('Ваш браузер не поддерживает системные уведомления.');
    }
    const perm = await Notification.requestPermission();
    updatePushButtonVisibility();
    if (perm === 'granted') {
        new Notification('QuantAcademy', { body: 'Системные уведомления успешно включены!' });
    } else if (perm === 'denied') {
        alert('Вы заблокировали уведомления. Разрешите их в настройках сайта (значок замка слева от адреса).');
    }
}

function subscribeRealtimeNotifications() {
    if (!currentProfile) return;
    supabaseClient
        .channel('notifs_' + currentProfile.id)
        .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: 'user_id=eq.' + currentProfile.id
        }, payload => {
            loadNotifications();
            if ('Notification' in window && Notification.permission === 'granted') {
                const n = payload.new;
                const sysNotif = new Notification(n.title, { body: n.body });
                sysNotif.onclick = () => {
                    window.focus();
                    if (n.link_url) window.location.href = n.link_url;
                };
            }
        })
        .subscribe();
}

async function loadNotifications() {
    if (!currentProfile) return;
    const { data } = await supabaseClient
        .from('notifications')
        .select('*')
        .eq('user_id', currentProfile.id)
        .order('created_at', { ascending: false })
        .limit(25);

    myNotifications = data || new Array();
    renderNotifications();
}

function renderNotifications() {
    const badge = document.getElementById('notif-count');
    const list = document.getElementById('notif-list');
    if (!badge || !list) return;

    const unreadCount = myNotifications.filter(n => !n.is_read).length;
    if (unreadCount > 0) {
        badge.textContent = unreadCount;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }

    list.innerHTML = '';
    if (!myNotifications.length) {
        list.textContent = 'Уведомлений пока нет.';
        return;
    }

    myNotifications.forEach(n => {
        const item = document.createElement('div');
        item.className = 'notif-item' + (n.is_read ? '' : ' unread');

        const t = document.createElement('div');
        t.className = 'notif-title';
        t.textContent = n.title;
        item.appendChild(t);

        const b = document.createElement('div');
        b.className = 'notif-body';
        b.textContent = n.body;
        item.appendChild(b);

        const dt = new Date(n.created_at);
        const timeDiv = document.createElement('div');
        timeDiv.className = 'notif-time';
        timeDiv.textContent = dt.toLocaleDateString('ru-RU') + ' ' + dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        item.appendChild(timeDiv);

        item.onclick = async () => {
            if (!n.is_read) {
                await supabaseClient.from('notifications').update({ is_read: true }).eq('id', n.id);
            }
            if (n.link_url && !window.location.pathname.endsWith(n.link_url)) {
                window.location.href = n.link_url;
            } else {
                await loadNotifications();
                document.getElementById('notif-dropdown').classList.add('hidden');
            }
        };

        list.appendChild(item);
    });
}

function toggleNotifDropdown() {
    const dd = document.getElementById('notif-dropdown');
    if (dd) dd.classList.toggle('hidden');
}

async function markAllNotifsRead() {
    if (!currentProfile) return;
    await supabaseClient
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', currentProfile.id)
        .eq('is_read', false);
    await loadNotifications();
}
