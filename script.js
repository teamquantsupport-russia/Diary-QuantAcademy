const SUPABASE_URL = 'https://' + 'snawexvsgtzdkugjxuwd' + '.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNuYXdleHZzZ3R6ZGt1Z2p4dXdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDA1MzMsImV4cCI6MjExMjIxNjUzM30.G9rMq6HI9LghVHoNfMO3IRGADQ0ZAGtGGONZBxcIaGw';

let supabaseClient;
let currentProfile = null;
let currentQuarter = 1;
let allClasses = new Array();
let allUsers = new Array();
let allSlots = new Array();
let allGrades = new Array();
let allHolidays = new Array();
let modalContext = null;
let allFinalGrades = new Array();

let allSubjects = new Array();

const WORK_TYPES_REF = new Array(
    new Array('Р/У', 'Работа на уроке'),
    new Array('Д/З', 'Домашнее задание'),
    new Array('ОТР / ОТП', 'Образец тестовой работы'),
    new Array('ТР / ТП', 'Тестовая работа'),
    new Array('ОИПР', 'Образец итоговой проверочной работы'),
    new Array('ИПР', 'Итоговая проверочная работа'),
    new Array('С/Р / К/Р', 'Самостоятельная / Контрольная работа'),
    new Array('АЗ / АЗ*', 'Академическая задолженность'),
    new Array('УП / Н / Б', 'Уважительная / Неуважительная причина / Болезнь'),
    new Array('НУ / НУ*', 'Нет урока')
);

const REASONS_LIST = new Array(
    new Array('', 'Без кода причины'),
    new Array('01.1.1', 'Отсутствие (УП)'),
    new Array('01.1.2', 'Отсутствие (Н)'),
    new Array('01.1.4', 'Отсутствие (Б / Нет урока)'),
    new Array('01.1.5', 'Отсутствие (Указывается учителем)'),
    new Array('01.1.АЗ', 'Отсутствие (УП) — АЗ'),
    new Array('01.2.АЗ', 'Отсутствие (Н) — АЗ'),
    new Array('01.3.АЗ', 'Отсутствие (Б) — АЗ'),
    new Array('01.4.АЗ', 'Невыполненное задание'),
    new Array('01.5.АЗ', 'Дополнительное задание учителя невыполнено'),
    new Array('01.1.УП', 'Выступление'),
    new Array('01.2.УП', 'Соревнования'),
    new Array('01.3.УП', 'Причина родителем не указана'),
    new Array('01.4.УП', 'Болезнь'),
    new Array('01.5.УП', 'Указывается учителем'),
    new Array('01.1.Н', 'Прогул'),
    new Array('01.2.Н', 'Опоздание на 10 минут и более'),
    new Array('01.3.Н', 'Неадекватное поведение ученика (вызов к деканату)'),
    new Array('01.4.Н', 'Неадекватное поведение ученика (вызов к ректорату)'),
    new Array('01.5.Н', 'Неадекватное поведение ученика (вызов к ректору лично)'),
    new Array('01.1.Б', 'Болезнь (не указана, вносится при принесении справки)'),
    new Array('01.2.Б', 'Болезнь легкого формата (ОРВИ, ОРЗ и т.д.)'),
    new Array('01.3.Б', 'Болезнь среднего формата (Острые кишечные инфекции и т.п.)'),
    new Array('01.4.Б', 'Болезнь тяжёлого формата (Тяжелая пневмония, острый вид COVID-19)'),
    new Array('01.1.НУ', 'Нет урока (причина не указана)'),
    new Array('01.2.НУ', 'Отпуск преподавателя'),
    new Array('01.3.НУ', 'Уважительная причина (преподаватель у ректората и т.п.)'),
    new Array('01.4.НУ', 'Неуважительная причина (прогул и т.п.)'),
    new Array('01.5.НУ', 'Другое (указывается преподавателем или ректоратом)')
);

const sdkScript = document.createElement('script');
sdkScript.src = 'https://' + 'cdn.jsdelivr.net' + '/npm/' + '@supabase/supabase-js@2';
sdkScript.onload = () => {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    initApp();
};
document.head.appendChild(sdkScript);

async function initApp() {
    if (localStorage.getItem('qa_dark_theme') === '1') {
        document.body.classList.add('dark-theme');
        const tBtn = document.getElementById('theme-toggle-btn');
        if (tBtn) tBtn.textContent = '☀️';
    }
    fillCodesReference();
    await loadClassesList();
    await loadSubjectsList();
    supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if (session) {
            document.getElementById('auth-section').classList.add('hidden');
            document.getElementById('app-section').classList.remove('hidden');
            await loadProfileAndData(session.user);
        } else {
            document.getElementById('auth-section').classList.remove('hidden');
            document.getElementById('app-section').classList.add('hidden');
        }
    });
}

async function loadClassesList() {
    const { data } = await supabaseClient.from('classes').select('*').order('name');
    allClasses = data || new Array();

    const regSel = document.getElementById('reg-class-select');
    if (regSel) {
        regSel.innerHTML = '<option value="">Выберите класс / группу...</option>';
        allClasses.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name;
            regSel.appendChild(opt);
        });
    }

    const staffSel = document.getElementById('staff-class-select');
    const genSel = document.getElementById('gen-class');
    const subjSel = document.getElementById('subj-class-select');
    const selects = new Array(staffSel, genSel, subjSel);

    selects.forEach(sel => {
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = '';
        allClasses.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name;
            sel.appendChild(opt);
        });
        if (prev) sel.value = prev;
    });

    if (genSel) {
        genSel.onchange = updateGenSubjectsDropdown;
    }

    renderClassesAdmin();
    renderSubjectsAdmin();
    updateGenSubjectsDropdown();
}

async function signUp() {
    const fullName = document.getElementById('full-name').value.trim();
    const classId = document.getElementById('reg-class-select').value;
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const msg = document.getElementById('auth-msg');
    if (!fullName) return msg.innerText = 'Введите ФИО!';
    if (!classId) return msg.innerText = 'Выберите класс / группу!';

    const { data, error } = await supabaseClient.auth.signUp({ email, password });
    if (error) return msg.innerText = 'Ошибка: ' + error.message;

    if (data.user) {
        await supabaseClient.from('profiles').upsert(
            new Array({ id: data.user.id, email: email, full_name: fullName, role: 'student', class_id: parseInt(classId, 10) })
        );
        msg.style.color = '#059669';
        msg.innerText = 'Регистрация успешна! Нажмите «Войти».';
    }
}

async function signIn() {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) document.getElementById('auth-msg').innerText = 'Ошибка: ' + error.message;
}

async function signOut() {
    await supabaseClient.auth.signOut();
}

function isStaff() {
    return currentProfile && (currentProfile.role === 'teacher' || currentProfile.role === 'director');
}

async function loadProfileAndData(user) {
    await loadClassesList();
    let { data: profile } = await supabaseClient.from('profiles').select('*').eq('id', user.id).single();
    if (!profile) {
        const role = user.email === 'team.quant.support@gmail.com' ? 'director' : 'student';
        const defaultClass = allClasses.length ? allClasses.at(0).id : null;
        const { data: created } = await supabaseClient
            .from('profiles')
            .insert(new Array({ id: user.id, email: user.email, full_name: user.email, role: role, class_id: defaultClass }))
            .select()
            .single();
        profile = created;
    }
    currentProfile = profile;
    document.getElementById('user-title').innerText = profile.full_name;

    const badge = document.getElementById('user-role-badge');
    badge.className = 'badge ' + profile.role;
    badge.innerText = profile.role === 'director' ? 'Директор' : (profile.role === 'teacher' ? 'Учитель' : 'Студент');

    const classBadge = document.getElementById('user-class-badge');
    const userCls = allClasses.find(c => c.id === profile.class_id);
    if (userCls && profile.role === 'student') {
        classBadge.textContent = userCls.name;
        classBadge.classList.remove('hidden');
    } else {
        classBadge.classList.add('hidden');
    }

    if (isStaff()) {
        document.getElementById('staff-student-bar').classList.remove('hidden');
        document.getElementById('tab-admin-btn').classList.remove('hidden');
        await loadStudentsAndUsers();
    } else {
        document.getElementById('staff-student-bar').classList.add('hidden');
        document.getElementById('tab-admin-btn').classList.add('hidden');
    }

    if (profile.role === 'director') {
        document.getElementById('director-roles-card').classList.remove('hidden');
    }

    await refreshJournalData();
}
async function loadStudentsAndUsers() {
    const { data: users } = await supabaseClient.from('profiles').select('*').order('full_name');
    allUsers = users || new Array();
    onStaffClassChange(false);

    if (currentProfile.role === 'director') {
        const list = document.getElementById('users-roles-list');
        list.innerHTML = '';
        allUsers.forEach(u => {
            const row = document.createElement('div');
            row.style.cssText = 'display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:8px 0; border-bottom:1px solid #eee;';

            const info = document.createElement('span');
            info.textContent = u.full_name + ' (' + u.email + ')';
            info.style.fontWeight = '600';
            row.appendChild(info);

            const controls = document.createElement('div');
            controls.style.cssText = 'display:flex; gap:8px;';

            const classSel = document.createElement('select');
            classSel.style.cssText = 'width:160px; margin:0;';
            const noCls = document.createElement('option');
            noCls.value = '';
            noCls.textContent = 'Без группы';
            classSel.appendChild(noCls);

            allClasses.forEach(c => {
                const o = document.createElement('option');
                o.value = c.id;
                o.textContent = c.name;
                if (u.class_id === c.id) o.selected = true;
                classSel.appendChild(o);
            });
            classSel.onchange = () => changeUserClass(u.id, classSel.value);

            const roleSel = document.createElement('select');
            roleSel.style.cssText = 'width:140px; margin:0;';
            const roles = new Array(
                new Array('student', 'Студент'),
                new Array('teacher', 'Учитель'),
                new Array('director', 'Директор')
            );
            roles.forEach(pair => {
                const o = document.createElement('option');
                o.value = pair.at(0);
                o.textContent = pair.at(1);
                if (u.role === pair.at(0)) o.selected = true;
                roleSel.appendChild(o);
            });
            roleSel.onchange = () => changeUserRole(u.id, roleSel.value);

            controls.appendChild(classSel);
            controls.appendChild(roleSel);
            row.appendChild(controls);
            list.appendChild(row);
        });
    }
}

function onStaffClassChange(shouldRender = true) {
    const classId = parseInt(document.getElementById('staff-class-select').value, 10);
    const students = allUsers.filter(u => u.role === 'student' && u.class_id === classId);
    const select = document.getElementById('student-select');
    select.innerHTML = '';

    if (!students.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'В этой группе нет учеников';
        select.appendChild(opt);
    } else {
        students.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id;
            opt.textContent = s.full_name + ' (' + s.email + ')';
            select.appendChild(opt);
        });
    }

    if (shouldRender) renderAll();
}

async function changeUserRole(userId, newRole) {
    await supabaseClient.from('profiles').update({ role: newRole }).eq('id', userId);
    alert('Роль обновлена!');
    await loadStudentsAndUsers();
}

async function changeUserClass(userId, newClassId) {
    const val = newClassId ? parseInt(newClassId, 10) : null;
    await supabaseClient.from('profiles').update({ class_id: val }).eq('id', userId);
    alert('Группа ученика обновлена!');
    await loadStudentsAndUsers();
}

async function refreshJournalData() {
    const { data: slots } = await supabaseClient.from('journal_slots').select('*').order('lesson_date');
    const { data: grades } = await supabaseClient.from('grades').select('*');
    const { data: holidays } = await supabaseClient.from('holidays').select('*').order('start_date');
    const { data: finals } = await supabaseClient.from('final_grades').select('*');

    allSlots = slots || new Array();
    allGrades = grades || new Array();
    allHolidays = holidays || new Array();
    allFinalGrades = finals || new Array();

    renderHolidays();
    renderAll();
}

function getSelectedStudentId() {
    return isStaff() ? document.getElementById('student-select').value : currentProfile.id;
}

function getActiveClassId() {
    if (isStaff()) {
        return parseInt(document.getElementById('staff-class-select').value, 10);
    }
    return currentProfile.class_id;
}

function selectQuarter(q) {
    currentQuarter = q;
    document.querySelectorAll('.q-btn').forEach((btn, idx) => btn.classList.toggle('active', idx + 1 === q));
    renderJournalTables();
}

function switchTab(tabName) {
    const tabs = new Array('journal', 'summary', 'codes', 'admin');
    tabs.forEach(t => {
        document.getElementById('tab-' + t).classList.toggle('hidden', t !== tabName);
    });
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('onclick').includes(tabName));
    });
}

function formatShortDate(dateStr) {
    const parts = dateStr.split('-');
    return parseInt(parts.at(2), 10) + '/' + parseInt(parts.at(1), 10);
}

function calcAvg(nums) {
    if (!nums.length) return '—';
    const avg = (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2);
    return nums.length < 3 ? avg + '*' : avg;
}

function makeCell(text, className, attrs) {
    const td = document.createElement('td');
    td.textContent = text;
    if (className) td.className = className;
    if (attrs) {
        Object.entries(attrs).forEach(entry => td.setAttribute(entry.at(0), entry.at(1)));
    }
    return td;
}

function renderAll() {
    renderJournalTables();
    renderSummaryTable();
}

function syncJournalSubjectFilter(classSubjects) {
    const sel = document.getElementById('j-filter-subject');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '<option value="ALL">Все предметы</option>';
    classSubjects.forEach(subj => {
        const opt = document.createElement('option');
        opt.value = subj;
        opt.textContent = subj;
        sel.appendChild(opt);
    });
    if (prev === 'ALL' || classSubjects.includes(prev)) {
        sel.value = prev;
    }
}

function renderJournalTables() {
    const studentId = getSelectedStudentId();
    const classId = getActiveClassId();
    const container = document.getElementById('journal-tables-container');
    container.innerHTML = '';

    if (!studentId) {
        container.innerHTML = '<div class="card">В выбранной группе пока нет учеников.</div>';
        return;
    }

    const allClassSubjects = allSubjects.filter(s => s.class_id === classId).map(s => s.name);
    syncJournalSubjectFilter(allClassSubjects);

    if (!allClassSubjects.length) {
        container.innerHTML = '<div class="card">Для этой группы пока не добавлены предметы.</div>';
        return;
    }

    const filterSubj = document.getElementById('j-filter-subject')?.value || 'ALL';
    const filterType = document.getElementById('j-filter-type')?.value || 'ALL';
    const filterDate = (document.getElementById('j-filter-date')?.value || '').trim().toLowerCase();

    const subjectsToRender = filterSubj === 'ALL' ? allClassSubjects : allClassSubjects.filter(s => s === filterSubj);

    subjectsToRender.forEach(subj => {
        const block = document.createElement('div');
        block.className = 'subject-block';

        const scroll = document.createElement('div');
        scroll.className = 'table-scroll';

        const tbl = document.createElement('table');
        tbl.className = 'excel-table';

        let slots = allSlots.filter(s => s.class_id === classId && s.quarter === currentQuarter && s.subject === subj);

        if (filterType !== 'ALL') {
            slots = slots.filter(s => {
                if (filterType === 'ОТР') return s.type_1 === 'ОТР' || s.type_1 === 'ОТП' || s.type_2 === 'ОТР' || s.type_2 === 'ОТП';
                if (filterType === 'ТР') return s.type_1 === 'ТР' || s.type_1 === 'ТП' || s.type_2 === 'ТР' || s.type_2 === 'ТП';
                if (filterType === 'С/Р') return s.type_1 === 'С/Р' || s.type_1 === 'К/Р' || s.type_2 === 'С/Р' || s.type_2 === 'К/Р';
                return s.type_1 === filterType || s.type_2 === filterType;
            });
        }

        if (filterDate) {
            slots = slots.filter(s => formatShortDate(s.lesson_date).includes(filterDate));
        }

        if (!slots.length) {
            const tr = document.createElement('tr');
            tr.appendChild(makeCell(subj, 'label-col'));
            const emptyTd = makeCell('Нет уроков по выбранным фильтрам в ' + currentQuarter + ' четверти.');
            emptyTd.style.color = '#6b7280';
            tr.appendChild(emptyTd);
            tr.appendChild(makeCell(currentQuarter + ' ЧЕТВ', 'itog-col'));
            tbl.appendChild(tr);
            scroll.appendChild(tbl);
            block.appendChild(scroll);
            container.appendChild(block);
            return;
        }

        const numericGrades = new Array();

        const tr1 = document.createElement('tr');
        tr1.appendChild(makeCell('1 урок', 'label-col'));
        slots.forEach(s => tr1.appendChild(makeCell(s.type_1, 'bg-' + s.color_tag)));
        tr1.appendChild(makeCell(currentQuarter + ' ЧЕТВ', 'itog-col'));
        tbl.appendChild(tr1);

        const tr2 = document.createElement('tr');
        tr2.appendChild(makeCell('2 урок', 'label-col'));
        slots.forEach(s => tr2.appendChild(makeCell(s.type_2, 'bg-' + s.color_tag)));
        tr2.appendChild(makeCell('', 'label-col'));
        tbl.appendChild(tr2);

        const trDate = document.createElement('tr');
        trDate.className = 'date-row';
        trDate.appendChild(makeCell('ДАТА', 'label-col'));
        slots.forEach(s => trDate.appendChild(makeCell(formatShortDate(s.lesson_date))));
        trDate.appendChild(makeCell('ИТОГ', 'itog-col'));
        tbl.appendChild(trDate);

        const buildGradeRow = (lessonNum, isFirstRow) => {
            const tr = document.createElement('tr');
            if (isFirstRow) {
                tr.appendChild(makeCell(subj, 'label-col', { rowspan: '2' }));
            }

            slots.forEach(s => {
                const g = allGrades.find(item => item.student_id === studentId && item.slot_id === s.id && item.lesson_num === lessonNum);
                const val = g ? g.grade_val : '';
                const num = parseFloat(val);
                if (!isNaN(num)) numericGrades.push(num);

                const isBad = val === '2' || val === '1' || val.includes('НУ');
                const cls = 'bg-' + s.color_tag + (isStaff() ? ' clickable-cell' : '') + (isBad ? ' grade-bad' : '');
                const td = makeCell(val, cls);

                if (g && g.reason_code) td.title = 'Причина: ' + g.reason_code;
                if (isStaff()) td.onclick = () => openCellModal(s.id, lessonNum);
                tr.appendChild(td);
            });

            if (isFirstRow) {
                tr.appendChild(makeCell('—', 'itog-col', { rowspan: '2' }));
            }
            return tr;
        };

        const trG1 = buildGradeRow(1, true);
        const trG2 = buildGradeRow(2, false);
        trG1.lastChild.textContent = calcAvg(numericGrades);

        tbl.appendChild(trG1);
        tbl.appendChild(trG2);
        scroll.appendChild(tbl);
        block.appendChild(scroll);
        container.appendChild(block);
    });
}

function getWorkAvgByMonths(studentId, classId, subj, workTypes, monthsArr) {
    const matchingSlotIds = allSlots
        .filter(s => {
            if (s.class_id !== classId || s.subject !== subj) return false;
            const month = parseInt(s.lesson_date.split('-').at(1), 10);
            if (!monthsArr.includes(month)) return false;
            return workTypes.includes(s.type_1) || workTypes.includes(s.type_2);
        })
        .map(s => s.id);

    const nums = allGrades
        .filter(g => g.student_id === studentId && matchingSlotIds.includes(g.slot_id))
        .map(g => parseFloat(g.grade_val))
        .filter(n => !isNaN(n));

    return nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : '—';
}

function getQuarterAutoAvg(studentId, classId, subj, quarter) {
    const slotIds = allSlots
        .filter(s => s.class_id === classId && s.quarter === quarter && s.subject === subj)
        .map(s => s.id);

    const nums = allGrades
        .filter(g => g.student_id === studentId && slotIds.includes(g.slot_id))
        .map(g => parseFloat(g.grade_val))
        .filter(n => !isNaN(n));

    return nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length) : null;
}

async function promptFinalGrade(studentId, classId, subj, periodKey, labelTitle) {
    if (!isStaff()) return;
    const existing = allFinalGrades.find(
        f => f.student_id === studentId && f.class_id === classId && f.subject === subj && f.period_key === periodKey
    );
    const currentVal = existing ? existing.grade_val : '';
    const input = prompt(
        'Итоговая оценка (' + subj + ' — ' + labelTitle + ').\nВведите оценку (5, 4, 3, 2, Н/А) или оставьте пустым для авторасчёта:',
        currentVal
    );
    if (input === null) return;

    const cleanVal = input.trim();
    if (!cleanVal) {
        await supabaseClient.from('final_grades').delete().match({
            student_id: studentId,
            class_id: classId,
            subject: subj,
            period_key: periodKey
        });
    } else {
        await supabaseClient.from('final_grades').upsert(
            new Array({
                student_id: studentId,
                class_id: classId,
                subject: subj,
                period_key: periodKey,
                grade_val: cleanVal
            }),
            { onConflict: 'student_id,class_id,subject,period_key' }
        );
    }
    await refreshJournalData();
}

function makeSummaryCell(studentId, classId, subj, periodKey, labelTitle, autoVal, extraClass) {
    const manual = allFinalGrades.find(
        f => f.student_id === studentId && f.class_id === classId && f.subject === subj && f.period_key === periodKey
    );
    const displayVal = manual ? manual.grade_val : autoVal;
    const cls = (extraClass || '') + (isStaff() ? ' clickable-cell' : '');
    const td = makeCell(displayVal, cls);

    if (manual) {
        td.style.fontWeight = '800';
        td.title = 'Выставлено вручную (авторасчёт: ' + autoVal + ')';
    }
    if (isStaff()) {
        td.onclick = () => promptFinalGrade(studentId, classId, subj, periodKey, labelTitle);
    }
    return td;
}

function renderSummaryTable() {
    const studentId = getSelectedStudentId();
    const classId = getActiveClassId();
    const tbl1 = document.getElementById('summary-table-part1');
    const tbl2 = document.getElementById('summary-table-part2');
    if (!tbl1 || !tbl2) return;

    tbl1.innerHTML = '';
    tbl2.innerHTML = '';
    if (!studentId) return;

    const classSubjects = allSubjects.filter(s => s.class_id === classId).map(s => s.name);

    // === ЧАСТЬ I (1 и 2 четверть) ===
    const h1 = document.createElement('tr');
    h1.className = 'date-row';
    const cols1 = new Array(
        new Array('ПРЕДМЕТ', ''),
        new Array('ОТР ОКТ', 'bg-otp'),
        new Array('ТР ОКТ', 'bg-tp'),
        new Array('1 четв', ''),
        new Array('ОТР ДЕК', 'bg-otp'),
        new Array('ТР ДЕК', 'bg-tp'),
        new Array('2 четв', '')
    );
    cols1.forEach(c => h1.appendChild(makeCell(c.at(0), c.at(1))));
    tbl1.appendChild(h1);

    // === ЧАСТЬ II (3, 4 четверть, ГОД, АТТ) ===
    const h2 = document.createElement('tr');
    h2.className = 'date-row';
    const cols2 = new Array(
        new Array('ПРЕДМЕТ', ''),
        new Array('ОТР ФЕВ', 'bg-otp'),
        new Array('ТР ФЕВ', 'bg-tp'),
        new Array('3 четв', ''),
        new Array('ОТР МАРТ', 'bg-otp'),
        new Array('ТР МАРТ', 'bg-tp'),
        new Array('ОИПР МАЙ', 'bg-oipr'),
        new Array('ИПР МАЙ', 'bg-ipr'),
        new Array('4 четв', ''),
        new Array('ГОД', 'itog-col'),
        new Array('АТТ', 'itog-col')
    );
    cols2.forEach(c => h2.appendChild(makeCell(c.at(0), c.at(1))));
    tbl2.appendChild(h2);

    const yearNumericList = new Array();

    classSubjects.forEach(subj => {
        // Строка для Части I
        const r1 = document.createElement('tr');
        r1.appendChild(makeCell(subj, 'label-col'));

        const otpOct = getWorkAvgByMonths(studentId, classId, subj, new Array('ОТР', 'ОТП'), new Array(9, 10));
        const trOct = getWorkAvgByMonths(studentId, classId, subj, new Array('ТР', 'ТП'), new Array(9, 10));
        const q1Auto = getQuarterAutoAvg(studentId, classId, subj, 1);

        const otpDec = getWorkAvgByMonths(studentId, classId, subj, new Array('ОТР', 'ОТП'), new Array(11, 12));
        const trDec = getWorkAvgByMonths(studentId, classId, subj, new Array('ТР', 'ТП'), new Array(11, 12));
        const q2Auto = getQuarterAutoAvg(studentId, classId, subj, 2);

        r1.appendChild(makeSummaryCell(studentId, classId, subj, 'otp_oct', 'ОТР ОКТ', otpOct, 'bg-otp'));
        r1.appendChild(makeSummaryCell(studentId, classId, subj, 'tr_oct', 'ТР ОКТ', trOct, 'bg-tp'));
        r1.appendChild(makeSummaryCell(studentId, classId, subj, 'q1', '1 четверть', q1Auto !== null ? q1Auto.toFixed(2) : '—', 'itog-col'));

        r1.appendChild(makeSummaryCell(studentId, classId, subj, 'otp_dec', 'ОТР ДЕК', otpDec, 'bg-otp'));
        r1.appendChild(makeSummaryCell(studentId, classId, subj, 'tr_dec', 'ТР ДЕК', trDec, 'bg-tp'));
        r1.appendChild(makeSummaryCell(studentId, classId, subj, 'q2', '2 четверть', q2Auto !== null ? q2Auto.toFixed(2) : '—', 'itog-col'));
        tbl1.appendChild(r1);

        // Строка для Части II
        const r2 = document.createElement('tr');
        r2.appendChild(makeCell(subj, 'label-col'));

        const otpFeb = getWorkAvgByMonths(studentId, classId, subj, new Array('ОТР', 'ОТП'), new Array(1, 2));
        const trFeb = getWorkAvgByMonths(studentId, classId, subj, new Array('ТР', 'ТП'), new Array(1, 2));
        const q3Auto = getQuarterAutoAvg(studentId, classId, subj, 3);

        const otpMar = getWorkAvgByMonths(studentId, classId, subj, new Array('ОТР', 'ОТП'), new Array(3, 4));
        const trMar = getWorkAvgByMonths(studentId, classId, subj, new Array('ТР', 'ТП'), new Array(3, 4));
        const oiprMay = getWorkAvgByMonths(studentId, classId, subj, new Array('ОИПР'), new Array(4, 5));
        const iprMay = getWorkAvgByMonths(studentId, classId, subj, new Array('ИПР'), new Array(5));
        const q4Auto = getQuarterAutoAvg(studentId, classId, subj, 4);

        const validQs = new Array(q1Auto, q2Auto, q3Auto, q4Auto).filter(v => v !== null);
        const yearAuto = validQs.length ? (validQs.reduce((a, b) => a + b, 0) / validQs.length).toFixed(2) : '—';

        const manualYear = allFinalGrades.find(
            f => f.student_id === studentId && f.class_id === classId && f.subject === subj && f.period_key === 'year'
        );
        const effectiveYearNum = parseFloat(manualYear ? manualYear.grade_val : yearAuto);
        if (!isNaN(effectiveYearNum)) yearNumericList.push(effectiveYearNum);

        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'otp_feb', 'ОТР ФЕВ', otpFeb, 'bg-otp'));
        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'tr_feb', 'ТР ФЕВ', trFeb, 'bg-tp'));
        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'q3', '3 четверть', q3Auto !== null ? q3Auto.toFixed(2) : '—', 'itog-col'));

        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'otp_mar', 'ОТР МАРТ', otpMar, 'bg-otp'));
        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'tr_mar', 'ТР МАРТ', trMar, 'bg-tp'));
        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'oipr_may', 'ОИПР МАЙ', oiprMay, 'bg-oipr'));
        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'ipr_may', 'ИПР МАЙ', iprMay, 'bg-ipr'));
        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'q4', '4 четверть', q4Auto !== null ? q4Auto.toFixed(2) : '—', 'itog-col'));

        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'year', 'ГОДОВАЯ', yearAuto, 'itog-col'));
        r2.appendChild(makeSummaryCell(studentId, classId, subj, 'att', 'АТТ (Итог)', yearAuto, 'itog-col'));
        tbl2.appendChild(r2);
    });

    const totalYearStr = yearNumericList.length
        ? (yearNumericList.reduce((a, b) => a + b, 0) / yearNumericList.length).toFixed(2)
        : '—';

    const f2 = document.createElement('tr');
    f2.appendChild(makeCell('ГОД ИТОГ:', 'itog-col'));
    const totalTd = makeCell(totalYearStr, '', { colspan: '10' });
    totalTd.style.cssText = 'font-weight:800; font-size:16px; background:#fef9c3;';
    f2.appendChild(totalTd);
    tbl2.appendChild(f2);
}

function openCellModal(slotId, lessonNum) {
    const studentId = getSelectedStudentId();
    const slot = allSlots.find(s => s.id === slotId);
    const existing = allGrades.find(g => g.student_id === studentId && g.slot_id === slotId && g.lesson_num === lessonNum);

    modalContext = { slotId: slotId, lessonNum: lessonNum, studentId: studentId };
    document.getElementById('modal-title').innerText = slot.subject + ' • ' + formatShortDate(slot.lesson_date) + ' (' + lessonNum + ' урок)';
    document.getElementById('modal-grade').value = existing ? existing.grade_val : '';
    document.getElementById('modal-type1').value = slot.type_1;
    document.getElementById('modal-type2').value = slot.type_2;
    document.getElementById('modal-color').value = slot.color_tag;

    const reasonSelect = document.getElementById('modal-reason');
    reasonSelect.innerHTML = '';
    REASONS_LIST.forEach(pair => {
        const opt = document.createElement('option');
        opt.value = pair.at(0);
        opt.textContent = pair.at(0) ? pair.at(0) + ' — ' + pair.at(1) : pair.at(1);
        if (existing && existing.reason_code === pair.at(0)) opt.selected = true;
        reasonSelect.appendChild(opt);
    });

    document.getElementById('cell-modal').classList.remove('hidden');
}

function closeModal() {
    document.getElementById('cell-modal').classList.add('hidden');
}

async function saveCellModal() {
    const { slotId, lessonNum, studentId } = modalContext;
    const gradeVal = document.getElementById('modal-grade').value.trim();
    const reasonCode = document.getElementById('modal-reason').value;
    const type1 = document.getElementById('modal-type1').value;
    const type2 = document.getElementById('modal-type2').value;
    const colorTag = document.getElementById('modal-color').value;

    await supabaseClient
        .from('journal_slots')
        .update({ type_1: type1, type_2: type2, color_tag: colorTag })
        .eq('id', slotId);

    if (!gradeVal) {
        await supabaseClient
            .from('grades')
            .delete()
            .match({ student_id: studentId, slot_id: slotId, lesson_num: lessonNum });
    } else {
        await supabaseClient
            .from('grades')
            .upsert(
                new Array({ student_id: studentId, slot_id: slotId, lesson_num: lessonNum, grade_val: gradeVal, reason_code: reasonCode }),
                { onConflict: 'student_id,slot_id,lesson_num' }
            );
    }

    closeModal();
    await refreshJournalData();
}

async function deleteCurrentSlot() {
    if (!confirm('Удалить эту дату и все оценки за этот день у всех учеников группы?')) return;
    await supabaseClient.from('journal_slots').delete().eq('id', modalContext.slotId);
    closeModal();
    await refreshJournalData();
}

function renderClassesAdmin() {
    const container = document.getElementById('classes-list');
    if (!container) return;
    container.innerHTML = '';
    allClasses.forEach(c => {
        const div = document.createElement('div');
        div.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid #eee;';

        const label = document.createElement('span');
        label.style.fontWeight = '700';
        label.textContent = c.name;
        div.appendChild(label);

        const btn = document.createElement('button');
        btn.textContent = 'Удалить';
        btn.style.cssText = 'background:#ef4444; padding:4px 10px; font-size:12px;';
        btn.onclick = () => deleteClass(c.id);

        div.appendChild(btn);
        container.appendChild(div);
    });
}

async function addClass() {
    const nameInput = document.getElementById('new-class-name');
    const name = nameInput.value.trim();
    if (!name) return alert('Введите название класса или группы!');
    const { error } = await supabaseClient.from('classes').insert(new Array({ name: name }));
    if (error) return alert('Ошибка: ' + error.message);
    nameInput.value = '';
    await loadClassesList();
    await loadStudentsAndUsers();
}

async function deleteClass(id) {
    if (!confirm('Удалить группу? Все уроки этой группы также будут удалены.')) return;
    await supabaseClient.from('classes').delete().eq('id', id);
    await loadClassesList();
    await loadStudentsAndUsers();
    await refreshJournalData();
}

async function generateJournalSlots() {
    const classId = parseInt(document.getElementById('gen-class').value, 10);
    const subject = document.getElementById('gen-subject').value;
    const quarter = parseInt(document.getElementById('gen-quarter').value, 10);
    const startStr = document.getElementById('gen-start').value;
    const endStr = document.getElementById('gen-end').value;
    const checkedDays = Array.from(document.querySelectorAll('.days-checkboxes input:checked')).map(cb => parseInt(cb.value, 10));

    if (!classId || !startStr || !endStr || !checkedDays.length) {
        return alert('Выберите группу, даты и хотя бы один день недели!');
    }

    let cur = new Date(startStr + 'T00:00:00');
    const end = new Date(endStr + 'T00:00:00');
    const newSlots = new Array();

    while (cur <= end) {
        const dayOfWeek = cur.getDay();
        const isoDate = cur.toISOString().split('T').at(0);
        const isHoliday = allHolidays.some(h => isoDate >= h.start_date && isoDate <= h.end_date);

        if (checkedDays.includes(dayOfWeek) && !isHoliday) {
            newSlots.push({ class_id: classId, quarter: quarter, subject: subject, lesson_date: isoDate, type_1: 'Р/У', type_2: 'Р/У', color_tag: 'none' });
        }
        cur.setDate(cur.getDate() + 1);
    }

    if (!newSlots.length) {
        return alert('Нет подходящих учебных дней (возможно, всё попало на каникулы).');
    }

    const { error } = await supabaseClient
        .from('journal_slots')
        .upsert(newSlots, { onConflict: 'class_id,quarter,subject,lesson_date', ignoreDuplicates: true });

    if (error) return alert('Ошибка: ' + error.message);

    alert('Успешно создано уроков для группы: ' + newSlots.length + '!');
    await refreshJournalData();
}

function renderHolidays() {
    const container = document.getElementById('holidays-list');
    container.innerHTML = '';
    allHolidays.forEach(h => {
        const div = document.createElement('div');
        div.style.cssText = 'display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid #eee;';
        div.textContent = h.title + ': ' + h.start_date + ' — ' + h.end_date;

        const btn = document.createElement('button');
        btn.textContent = 'Удалить';
        btn.style.cssText = 'background:#ef4444; padding:3px 8px; font-size:12px;';
        btn.onclick = () => deleteHoliday(h.id);

        div.appendChild(btn);
        container.appendChild(div);
    });
}

async function addHoliday() {
    const title = document.getElementById('hol-title').value.trim();
    const start_date = document.getElementById('hol-start').value;
    const end_date = document.getElementById('hol-end').value;
    if (!title || !start_date || !end_date) return alert('Заполните все поля каникул!');

    await supabaseClient.from('holidays').insert(new Array({ title: title, start_date: start_date, end_date: end_date }));
    document.getElementById('hol-title').value = '';
    await refreshJournalData();
}

async function deleteHoliday(id) {
    await supabaseClient.from('holidays').delete().eq('id', id);
    await refreshJournalData();
}

function fillCodesReference() {
    const container = document.getElementById('codes-container');
    container.innerHTML = '';

    const buildRefTable = (titleText, headers, rows) => {
        const wrap = document.createElement('div');
        const h4 = document.createElement('h4');
        h4.textContent = titleText;
        h4.style.marginBottom = '8px';
        wrap.appendChild(h4);

        const tbl = document.createElement('table');
        tbl.className = 'excel-table';
        tbl.style.minWidth = '100%';

        const hRow = document.createElement('tr');
        hRow.className = 'date-row';
        headers.forEach(h => hRow.appendChild(makeCell(h)));
        tbl.appendChild(hRow);

        rows.forEach(pair => {
            const tr = document.createElement('tr');
            const c1 = makeCell(pair.at(0));
            c1.style.fontWeight = '700';
            const c2 = makeCell(pair.at(1));
            c2.style.textAlign = 'left';
            tr.appendChild(c1);
            tr.appendChild(c2);
            tbl.appendChild(tr);
        });

        wrap.appendChild(tbl);
        return wrap;
    };

    container.appendChild(buildRefTable('Виды работ и отметки', new Array('Код', 'Расшифровка'), WORK_TYPES_REF));
    container.appendChild(buildRefTable('Коды причин (из классификатора)', new Array('Номер', 'Причина'), REASONS_LIST.slice(1)));
}

function renderClassesAdmin() {
    const container = document.getElementById('classes-list');
    if (!container) return;
    container.innerHTML = '';
    allClasses.forEach(c => {
        const div = document.createElement('div');
        div.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid #eee;';

        const label = document.createElement('span');
        label.style.fontWeight = '700';
        label.textContent = c.name;
        div.appendChild(label);

        const btn = document.createElement('button');
        btn.textContent = 'Удалить';
        btn.style.cssText = 'background:#ef4444; padding:4px 10px; font-size:12px;';
        btn.onclick = () => deleteClass(c.id);

        div.appendChild(btn);
        container.appendChild(div);
    });
}

async function addClass() {
    const nameInput = document.getElementById('new-class-name');
    const name = nameInput.value.trim();
    if (!name) return alert('Введите название класса или группы!');
    const { error } = await supabaseClient.from('classes').insert(new Array({ name: name }));
    if (error) return alert('Ошибка: ' + error.message);
    nameInput.value = '';
    await loadClassesList();
    await loadStudentsAndUsers();
}

async function deleteClass(id) {
    if (!confirm('Удалить группу? Все уроки этой группы также будут удалены.')) return;
    await supabaseClient.from('classes').delete().eq('id', id);
    await loadClassesList();
    await loadStudentsAndUsers();
    await refreshJournalData();
}

async function loadSubjectsList() {
    const { data } = await supabaseClient.from('subjects').select('*').order('id');
    allSubjects = data || new Array();
    renderSubjectsAdmin();
    updateGenSubjectsDropdown();
}

function updateGenSubjectsDropdown() {
    const genClassId = parseInt(document.getElementById('gen-class')?.value, 10);
    const genSubj = document.getElementById('gen-subject');
    if (!genSubj) return;

    const filtered = allSubjects.filter(s => s.class_id === genClassId);
    genSubj.innerHTML = '';
    if (!filtered.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Нет предметов у этой группы';
        genSubj.appendChild(opt);
        return;
    }
    filtered.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.name;
        opt.textContent = s.name;
        genSubj.appendChild(opt);
    });
}

function renderSubjectsAdmin() {
    const container = document.getElementById('subjects-list');
    const sel = document.getElementById('subj-class-select');
    if (!container || !sel) return;

    const classId = parseInt(sel.value, 10);
    const filtered = allSubjects.filter(s => s.class_id === classId);
    container.innerHTML = '';

    if (!filtered.length) {
        container.textContent = 'У этой группы пока нет предметов.';
        return;
    }

    filtered.forEach(s => {
        const div = document.createElement('div');
        div.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid #eee;';

        const label = document.createElement('span');
        label.style.fontWeight = '700';
        label.textContent = s.name;
        div.appendChild(label);

        const btn = document.createElement('button');
        btn.textContent = 'Удалить';
        btn.style.cssText = 'background:#ef4444; padding:4px 10px; font-size:12px;';
        btn.onclick = () => deleteSubject(s.id, s.name);

        div.appendChild(btn);
        container.appendChild(div);
    });
}

async function addSubject() {
    const classId = parseInt(document.getElementById('subj-class-select').value, 10);
    const input = document.getElementById('new-subject-name');
    const name = input.value.trim();
    if (!classId) return alert('Сначала выберите или создайте группу!');
    if (!name) return alert('Введите название предмета!');

    const { error } = await supabaseClient.from('subjects').insert(new Array({ class_id: classId, name: name }));
    if (error) return alert('Ошибка: ' + error.message);

    input.value = '';
    await loadSubjectsList();
    renderAll();
}

async function deleteSubject(id, name) {
    if (!confirm('Удалить предмет «' + name + '» у этой группы?')) return;
    await supabaseClient.from('subjects').delete().eq('id', id);
    await loadSubjectsList();
    renderAll();
}

// === ПЕРЕКЛЮЧЕНИЕ ТЁМНОЙ ТЕМЫ ===
function toggleTheme() {
    const isDark = document.body.classList.toggle('dark-theme');
    localStorage.setItem('qa_dark_theme', isDark ? '1' : '0');
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) btn.textContent = isDark ? '☀️' : '🌙';
}

// === МАССОВОЕ ВЫСТАВЛЕНИЕ ОЦЕНОК ВСЕМУ КЛАССУ ===
let bulkSlotId = null;

function openBulkModalFromCell() {
    if (!modalContext) return;
    bulkSlotId = modalContext.slotId;
    closeModal();

    const slot = allSlots.find(s => s.id === bulkSlotId);
    const classStudents = allUsers.filter(u => u.role === 'student' && u.class_id === slot.class_id);

    document.getElementById('bulk-modal-title').textContent = slot.subject + ' • ' + formatShortDate(slot.lesson_date) + ' — Оценки классу';
    const list = document.getElementById('bulk-students-list');
    list.innerHTML = '';

    if (!classStudents.length) {
        list.textContent = 'В этой группе нет учеников.';
        document.getElementById('bulk-modal').classList.remove('hidden');
        return;
    }

    classStudents.forEach(st => {
        const g1 = allGrades.find(g => g.student_id === st.id && g.slot_id === bulkSlotId && g.lesson_num === 1);
        const g2 = allGrades.find(g => g.student_id === st.id && g.slot_id === bulkSlotId && g.lesson_num === 2);

        const row = document.createElement('div');
        row.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 0; border-bottom:1px solid #e5e7eb;';
        row.setAttribute('data-student-id', st.id);

        const nameSpan = document.createElement('span');
        nameSpan.style.cssText = 'flex:1; font-weight:600; font-size:14px;';
        nameSpan.textContent = st.full_name;
        row.appendChild(nameSpan);

        const inp1 = document.createElement('input');
        inp1.type = 'text';
        inp1.placeholder = '1 ур.';
        inp1.value = g1 ? g1.grade_val : '';
        inp1.className = 'bulk-g1';
        inp1.style.cssText = 'width:70px; margin:0; text-align:center; font-weight:700;';
        row.appendChild(inp1);

        const inp2 = document.createElement('input');
        inp2.type = 'text';
        inp2.placeholder = '2 ур.';
        inp2.value = g2 ? g2.grade_val : '';
        inp2.className = 'bulk-g2';
        inp2.style.cssText = 'width:70px; margin:0; text-align:center; font-weight:700;';
        row.appendChild(inp2);

        list.appendChild(row);
    });

    document.getElementById('bulk-modal').classList.remove('hidden');
}

function closeBulkModal() {
    document.getElementById('bulk-modal').classList.add('hidden');
}

async function saveBulkGrades() {
    if (!bulkSlotId) return;
    const btn = document.getElementById('btn-save-bulk');
    btn.disabled = true;
    btn.textContent = 'Сохранение...';

    const rows = document.querySelectorAll('#bulk-students-list > div[data-student-id]');
    const toUpsert = new Array();

    for (const row of rows) {
        const stId = row.getAttribute('data-student-id');
        const v1 = row.querySelector('.bulk-g1').value.trim();
        const v2 = row.querySelector('.bulk-g2').value.trim();

        if (v1) {
            toUpsert.push({ student_id: stId, slot_id: bulkSlotId, lesson_num: 1, grade_val: v1 });
        } else {
            await supabaseClient.from('grades').delete().match({ student_id: stId, slot_id: bulkSlotId, lesson_num: 1 });
        }

        if (v2) {
            toUpsert.push({ student_id: stId, slot_id: bulkSlotId, lesson_num: 2, grade_val: v2 });
        } else {
            await supabaseClient.from('grades').delete().match({ student_id: stId, slot_id: bulkSlotId, lesson_num: 2 });
        }
    }

    if (toUpsert.length) {
        await supabaseClient.from('grades').upsert(toUpsert, { onConflict: 'student_id,slot_id,lesson_num' });
    }

    btn.disabled = false;
    btn.textContent = 'Сохранить всем';
    closeBulkModal();
    await refreshJournalData();
}

// === ЭКСПОРТ СВОДНОЙ ВЕДОМОСТИ В EXCEL (CSV) ===
function exportSummaryToExcel() {
    const tbl1 = document.getElementById('summary-table-part1');
    const tbl2 = document.getElementById('summary-table-part2');
    if (!tbl1 || !tbl2) return;

    const studentName = isStaff()
        ? document.getElementById('student-select').selectedOptions.item(0)?.textContent || 'Ученик'
        : currentProfile.full_name;

    const lines = new Array();
    lines.push('Сводная ведомость успеваемости;' + studentName);
    lines.push('');
    lines.push('ЧАСТЬ I (1-2 четверти)');

    const extractTableRows = (tbl) => {
        Array.from(tbl.querySelectorAll('tr')).forEach(tr => {
            const cells = Array.from(tr.querySelectorAll('td')).map(td => '"' + td.textContent.replaceAll('"', '""') + '"');
            lines.push(cells.join(';'));
        });
    };

    extractTableRows(tbl1);
    lines.push('');
    lines.push('ЧАСТЬ II (3-4 четверти и Итоги года)');
    extractTableRows(tbl2);

    const csvContent = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = 'Ведомость_' + studentName.split(' ').at(0) + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}



