const SUPABASE_URL = 'https://' + 'snawexvsgtzdkugjxuwd' + '.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNuYXdleHZzZ3R6ZGt1Z2p4dXdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDA1MzMsImV4cCI6MjExMjIxNjUzM30.G9rMq6HI9LghVHoNfMO3IRGADQ0ZAGtGGONZBxcIaGw';

let supabaseClient;
let currentProfile = null;
let allClasses = new Array();
let allUsers = new Array();
let allPapers = new Array();
let allAttempts = new Array();
let selectedSubjectTab = 'ALL';
let activePaperId = null;
let allExamSections = new Array();

const sdkScript = document.createElement('script');
sdkScript.src = 'https://' + 'cdn.jsdelivr.net' + '/npm/' + '@supabase/supabase-js@2';
sdkScript.onload = () => {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    initTestsPage();
};
document.head.appendChild(sdkScript);

async function initTestsPage() {
    if (localStorage.getItem('qa_dark_theme') === '1') {
        document.body.classList.add('dark-theme');
        const tBtn = document.getElementById('theme-toggle-btn');
        if (tBtn) tBtn.textContent = '☀️';
    }

    const { data, error } = await supabaseClient.auth.getSession();
    if (error || !data || !data.session) {
        const box = document.getElementById('loading-box');
        if (box) {
            box.innerHTML = '<h3>Нет активной сессии</h3><p style="margin:10px 0;">Войдите в аккаунт на главной странице.</p><a href="index.html"><button>На главную</button></a>';
        }
        return;
    }

    document.getElementById('loading-box').classList.add('hidden');
    document.getElementById('tests-app').classList.remove('hidden');
    await loadTestsContext(data.session.user);
}

function toggleTheme() {
    const isDark = document.body.classList.toggle('dark-theme');
    localStorage.setItem('qa_dark_theme', isDark ? '1' : '0');
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) btn.textContent = isDark ? '☀️' : '🌙';
}

async function signOutTests() {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
}

function isStaff() {
    return currentProfile && (currentProfile.role === 'teacher' || currentProfile.role === 'director');
}

function getActiveClassId() {
    if (isStaff()) {
        const val = document.getElementById('tests-class-select')?.value;
        return val ? parseInt(val, 10) : null;
    }
    return currentProfile ? currentProfile.class_id : null;
}

async function loadTestsContext(user) {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('id', user.id).single();
    if (!profile) return;
    currentProfile = profile;

    const { data: classesData } = await supabaseClient.from('classes').select('*').order('name');
    allClasses = classesData || new Array();

    document.getElementById('tests-user-title').textContent = profile.full_name;
    const badge = document.getElementById('tests-role-badge');
    badge.className = 'badge ' + profile.role;
    badge.textContent = profile.role === 'director' ? 'Директор' : (profile.role === 'teacher' ? 'Учитель' : 'Студент');

    const classBadge = document.getElementById('tests-class-badge');
    const userCls = allClasses.find(c => c.id === profile.class_id);

    if (isStaff()) {
        document.getElementById('tests-staff-bar').classList.remove('hidden');
        classBadge.classList.add('hidden');

        const { data: usersData } = await supabaseClient.from('profiles').select('*').order('full_name');
        allUsers = usersData || new Array();

        const classSel = document.getElementById('tests-class-select');
        classSel.innerHTML = '';
        allClasses.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name;
            classSel.appendChild(opt);
        });

        addBuilderTaskRow();
    } else {
        document.getElementById('tests-staff-bar').classList.add('hidden');
        if (userCls) {
            classBadge.textContent = userCls.name;
            classBadge.classList.remove('hidden');
        }
    }

    await refreshExamsData();
}

function updateBuilderSubjectsList() {
    const classId = getActiveClassId();
    const sel = document.getElementById('bld-subject');
    if (!sel) return;

    const customSecs = allExamSections
        .filter(s => s.class_id === classId)
        .map(s => s.name);

    const paperSecs = allPapers
        .filter(p => p.class_id === classId)
        .map(p => p.subject_title);

    const merged = Array.from(new Set(customSecs.concat(paperSecs)));

    sel.innerHTML = '';
    if (!merged.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Нажмите «+», чтобы создать предмет';
        sel.appendChild(opt);
        return;
    }

    merged.forEach(subj => {
        const opt = document.createElement('option');
        opt.value = subj;
        opt.textContent = subj;
        sel.appendChild(opt);
    });
}

async function promptAddExamSection() {
    const classId = getActiveClassId();
    if (!classId) return alert('Сначала выберите группу!');

    const name = prompt('Введите официальное название нового раздела / предмета:');
    if (!name || !name.trim()) return;

    const cleanName = name.trim();
    const { error } = await supabaseClient.from('exam_sections').insert(new Array({
        class_id: classId,
        name: cleanName
    }));

    if (error) return alert('Ошибка добавления раздела: ' + error.message);

    await refreshExamsData();
    const sel = document.getElementById('bld-subject');
    if (sel) sel.value = cleanName;
}

async function deleteSelectedExamSection() {
    const classId = getActiveClassId();
    const sel = document.getElementById('bld-subject');
    const val = sel ? sel.value : '';
    if (!val) return;

    if (!confirm('Удалить раздел «' + val + '» из списка этой группы?')) return;

    await supabaseClient.from('exam_sections').delete().match({
        class_id: classId,
        name: val
    });

    await refreshExamsData();
}

function onTestsClassChange() {
    selectedSubjectTab = 'ALL';
    updateBuilderSubjectsList();
    closeExamViewer();
    renderSubjectSections();
    renderPapersList();
}

async function refreshExamsData() {
    const { data: papers } = await supabaseClient.from('exam_papers').select('*').order('created_at', { ascending: false });
    const { data: attempts } = await supabaseClient.from('exam_attempts').select('*');
    const { data: sections } = await supabaseClient.from('exam_sections').select('*').order('id');

    allPapers = papers || new Array();
    allAttempts = attempts || new Array();
    allExamSections = sections || new Array();

    updateBuilderSubjectsList();
    renderSubjectSections();
    renderPapersList();
}

function toggleBuilderCard() {
    document.getElementById('tests-builder-card').classList.toggle('hidden');
}

function addBuilderTaskRow() {
    const container = document.getElementById('bld-tasks-container');
    const idx = container.children.length + 1;

    const box = document.createElement('div');
    box.className = 'bld-task-row';
    box.style.cssText = 'border:1px solid #cbd5e1; border-radius:8px; padding:12px; margin-bottom:10px; background:rgba(148,163,184,0.08);';

    const grid = document.createElement('div');
    grid.className = 'form-grid';

    grid.innerHTML =
        '<div><label>№ задания:</label><input type="text" class="t-num" value="' + idx + '" placeholder="Напр. 1 или 4(1)"></div>' +
        '<div><label>Правильный ответ (для автопроверки):</label><input type="text" class="t-ans" placeholder="Напр. 4"></div>' +
        '<div><label>Макс. балл:</label><input type="number" class="t-max" value="1" min="1" max="10"></div>';

    box.appendChild(grid);

    const textLbl = document.createElement('label');
    textLbl.textContent = 'Условие задания:';
    box.appendChild(textLbl);

    const textInp = document.createElement('input');
    textInp.type = 'text';
    textInp.className = 't-text';
    textInp.placeholder = 'Например: Решите выражение: 1 + 3';
    box.appendChild(textInp);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.textContent = 'Убрать задание';
    delBtn.style.cssText = 'background:#ef4444; padding:4px 10px; font-size:12px;';
    delBtn.onclick = () => box.remove();
    box.appendChild(delBtn);

    container.appendChild(box);
}

async function saveExamPaper() {
    const classId = getActiveClassId();
    const subjectTitle = document.getElementById('bld-subject').value.trim();
    const examTitle = document.getElementById('bld-title').value.trim();
    const variantLabel = document.getElementById('bld-variant').value.trim() || 'Вариант 1';
    const duration = parseInt(document.getElementById('bld-duration').value, 10) || 45;
    const instruction = document.getElementById('bld-instruction').value.trim();

    if (!classId || !subjectTitle || !examTitle) {
        return alert('Укажите группу, официальный предмет и название работы!');
    }

    const rows = document.querySelectorAll('#bld-tasks-container .bld-task-row');
    const tasks = new Array();

    rows.forEach(r => {
        const num = r.querySelector('.t-num').value.trim();
        const text = r.querySelector('.t-text').value.trim();
        const ans = r.querySelector('.t-ans').value.trim();
        const maxScore = parseFloat(r.querySelector('.t-max').value) || 1;
        if (num && text) {
            tasks.push({ num: num, text: text, correct_answer: ans, max_score: maxScore });
        }
    });

    if (!tasks.length) {
        return alert('Добавьте хотя бы одно задание с условием!');
    }

    const btn = document.getElementById('btn-save-paper');
    btn.disabled = true;
    btn.textContent = 'Публикация...';

    const { error } = await supabaseClient.from('exam_papers').insert(new Array({
        class_id: classId,
        subject_title: subjectTitle,
        exam_title: examTitle,
        variant_label: variantLabel,
        duration_minutes: duration,
        instruction_text: instruction,
        tasks_json: tasks,
        created_by: currentProfile.id
    }));

    btn.disabled = false;
    btn.textContent = 'Опубликовать вариант работы';

    if (error) return alert('Ошибка сохранения: ' + error.message);

    document.getElementById('bld-title').value = '';
    document.getElementById('bld-tasks-container').innerHTML = '';
    addBuilderTaskRow();
    toggleBuilderCard();
    await refreshExamsData();
}

async function deleteExamPaper(paperId) {
    if (!confirm('Удалить этот вариант контрольной работы и все ответы по нему?')) return;
    await supabaseClient.from('exam_papers').delete().eq('id', paperId);
    await refreshExamsData();
}

function renderSubjectSections() {
    const bar = document.getElementById('tests-sections-bar');
    bar.innerHTML = '';

    const classId = getActiveClassId();
    const classPapers = allPapers.filter(p => p.class_id === classId);
    const uniqueSubjects = Array.from(new Set(classPapers.map(p => p.subject_title)));

    const allBtn = document.createElement('button');
    allBtn.className = 'pill-btn' + (selectedSubjectTab === 'ALL' ? ' active' : '');
    allBtn.textContent = 'Все разделы (' + classPapers.length + ')';
    allBtn.onclick = () => {
        selectedSubjectTab = 'ALL';
        renderSubjectSections();
        renderPapersList();
    };
    bar.appendChild(allBtn);

    uniqueSubjects.forEach(subj => {
        const count = classPapers.filter(p => p.subject_title === subj).length;
        const btn = document.createElement('button');
        btn.className = 'pill-btn' + (selectedSubjectTab === subj ? ' active' : '');
        btn.textContent = subj + ' (' + count + ')';
        btn.onclick = () => {
            selectedSubjectTab = subj;
            renderSubjectSections();
            renderPapersList();
        };
        bar.appendChild(btn);
    });
}

function renderPapersList() {
    const container = document.getElementById('tests-papers-list');
    container.innerHTML = '';

    const classId = getActiveClassId();
    let papers = allPapers.filter(p => p.class_id === classId);
    if (selectedSubjectTab !== 'ALL') {
        papers = papers.filter(p => p.subject_title === selectedSubjectTab);
    }

    if (!papers.length) {
        const empty = document.createElement('div');
        empty.className = 'card';
        empty.style.color = '#6b7280';
        empty.textContent = 'В этом разделе пока нет опубликованных контрольных работ.';
        container.appendChild(empty);
        return;
    }

    papers.forEach(paper => {
        const card = document.createElement('div');
        card.className = 'card';
        card.style.cssText = 'display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; border-left:5px solid #2563eb;';

        const left = document.createElement('div');
        const subjTag = document.createElement('span');
        subjTag.className = 'badge';
        subjTag.style.cssText = 'background:#dbeafe; color:#1e40af; margin-bottom:6px;';
        subjTag.textContent = paper.subject_title;
        left.appendChild(subjTag);

        const titleH3 = document.createElement('h3');
        titleH3.textContent = paper.exam_title + ' — ' + paper.variant_label;
        left.appendChild(titleH3);

        const meta = document.createElement('div');
        meta.style.cssText = 'font-size:13px; color:#6b7280; margin-top:4px;';
        meta.textContent = 'Заданий: ' + paper.tasks_json.length + ' • Время: ' + paper.duration_minutes + ' мин.';
        left.appendChild(meta);

        if (!isStaff()) {
            const myAtt = allAttempts.find(a => a.paper_id === paper.id && a.student_id === currentProfile.id);
            if (myAtt) {
                const resTag = document.createElement('div');
                resTag.style.cssText = 'margin-top:6px; font-weight:700; color:#059669; font-size:14px;';
                resTag.textContent = 'Сдано • Набрано баллов: ' + myAtt.total_score + ' из ' + myAtt.max_total_score;
                left.appendChild(resTag);
            }
        }

        card.appendChild(left);

        const right = document.createElement('div');
        right.style.cssText = 'display:flex; gap:8px;';

        const openBtn = document.createElement('button');
        openBtn.textContent = isStaff() ? 'Открыть бланк / Проверку' : 'Открыть бланк работы';
        openBtn.onclick = () => openExamViewer(paper.id);
        right.appendChild(openBtn);

        if (isStaff()) {
            const delBtn = document.createElement('button');
            delBtn.textContent = 'Удалить';
            delBtn.style.background = '#ef4444';
            delBtn.onclick = () => deleteExamPaper(paper.id);
            right.appendChild(delBtn);
        }

        card.appendChild(right);
        container.appendChild(card);
    });
}

function openExamViewer(paperId) {
    activePaperId = paperId;
    document.getElementById('tests-sections-bar').classList.add('hidden');
    document.getElementById('tests-papers-list').classList.add('hidden');
    document.getElementById('tests-builder-card').classList.add('hidden');
    document.getElementById('exam-viewer-wrap').classList.remove('hidden');

    const paper = allPapers.find(p => p.id === paperId);
    const staffWrap = document.getElementById('viewer-staff-student-wrap');
    const submitBtn = document.getElementById('btn-submit-exam');

    if (isStaff()) {
        staffWrap.classList.remove('hidden');
        submitBtn.classList.add('hidden');

        const sel = document.getElementById('viewer-student-select');
        sel.innerHTML = '<option value="BLANK">Пустой образец бланка</option>';
        const classStudents = allUsers.filter(u => u.role === 'student' && u.class_id === paper.class_id);
        classStudents.forEach(st => {
            const att = allAttempts.find(a => a.paper_id === paperId && a.student_id === st.id);
            const opt = document.createElement('option');
            opt.value = st.id;
            opt.textContent = st.full_name + (att ? ' (' + att.total_score + '/' + att.max_total_score + ' б.)' : ' (не сдано)');
            sel.appendChild(opt);
        });
    } else {
        staffWrap.classList.add('hidden');
        submitBtn.classList.remove('hidden');
    }

    renderA4Sheets();
}

function closeExamViewer() {
    activePaperId = null;
    document.getElementById('exam-viewer-wrap').classList.add('hidden');
    document.getElementById('tests-sections-bar').classList.remove('hidden');
    document.getElementById('tests-papers-list').classList.remove('hidden');
}

function onViewerStudentChange() {
    renderA4Sheets();
}

function renderA4Sheets() {
    const paper = allPapers.find(p => p.id === activePaperId);
    if (!paper) return;

    const container = document.getElementById('a4-sheets-container');
    container.innerHTML = '';

    const clsObj = allClasses.find(c => c.id === paper.class_id);
    const groupName = clsObj ? clsObj.name : '';

    let targetStudentId = currentProfile.id;
    if (isStaff()) {
        targetStudentId = document.getElementById('viewer-student-select').value;
    }

    const attempt = targetStudentId !== 'BLANK'
        ? allAttempts.find(a => a.paper_id === paper.id && a.student_id === targetStudentId)
        : null;

    const participantCode = targetStudentId !== 'BLANK' ? targetStudentId.slice(0, 6).toUpperCase() : 'ОБРАЗЕЦ';
    const tasks = paper.tasks_json || new Array();

    // === ЛИСТ 1: ТИТУЛЬНЫЙ ЛИСТ + ИНСТРУКЦИЯ + ТАБЛИЦА БАЛЛОВ ===
    const sheet1 = document.createElement('div');
    sheet1.className = 'a4-sheet';

    sheet1.innerHTML =
        '<div class="a4-header">' +
            '<div><strong>' + paper.exam_title + '. ' + paper.subject_title + '.</strong><br><span style="font-size:11px;">QuantAcademy</span></div>' +
            '<div style="display:flex; gap:8px;">' +
                '<div class="a4-header-box">Код участника<br><strong>' + participantCode + '</strong></div>' +
                '<div class="a4-header-box">Группа<br><strong>' + groupName + '</strong></div>' +
            '</div>' +
        '</div>' +
        '<div class="a4-title-block">' +
            '<h1>' + paper.exam_title + '<br>По предмету «' + paper.subject_title + '»</h1>' +
            '<div class="a4-sub">Группа: ' + groupName + '</div>' +
            '<div class="a4-sub">' + paper.variant_label + '</div>' +
        '</div>' +
        '<div class="a4-instruction">' +
            '<h4>Инструкция по выполнению заданий тестовой работы</h4>' +
            '<p>' + paper.instruction_text + '</p>' +
            '<p>Советуем выполнять задания в том порядке, в котором они даны. Если после выполнения работы у Вас останется время, то Вы сможете вернуться к пропущенным заданиям.</p>' +
        '</div>' +
        '<div class="a4-goodluck">Желаем успеха!</div>';

    // Таблица внесения баллов участника (внизу титульного листа)
    const tableWrap = document.createElement('div');
    tableWrap.style.marginTop = '40px';
    const tblCaption = document.createElement('div');
    tblCaption.style.cssText = 'font-size:12px; font-style:italic; margin-bottom:4px;';
    tblCaption.textContent = 'Таблица для внесения баллов участника';
    tableWrap.appendChild(tblCaption);

    const scoreTbl = document.createElement('table');
    scoreTbl.className = 'a4-score-table';

    const trHead = document.createElement('tr');
    trHead.innerHTML = '<th style="width:90px;">Номер задания</th>';
    tasks.forEach(t => {
        const th = document.createElement('th');
        th.textContent = t.num;
        trHead.appendChild(th);
    });
    const thSum = document.createElement('th');
    thSum.style.width = '110px';
    thSum.textContent = 'Сумма баллов';
    trHead.appendChild(thSum);
    scoreTbl.appendChild(trHead);

    const trScores = document.createElement('tr');
    trScores.innerHTML = '<td>Баллы</td>';
    tasks.forEach((t, idx) => {
        const td = document.createElement('td');
        td.className = 'a4-score-box-cell';
        const sc = attempt && attempt.scores_json ? attempt.scores_json[idx] : '';
        td.textContent = sc !== undefined && sc !== '' ? sc : '';
        trScores.appendChild(td);
    });
    const tdTotal = document.createElement('td');
    tdTotal.className = 'a4-score-box-cell';
    tdTotal.textContent = attempt ? (attempt.total_score + ' / ' + attempt.max_total_score) : '';
    trScores.appendChild(tdTotal);
    scoreTbl.appendChild(trScores);

    tableWrap.appendChild(scoreTbl);
    sheet1.appendChild(tableWrap);
    container.appendChild(sheet1);

    // === ЛИСТ 2: ЗАДАНИЯ В КРУЖОЧКАХ + КЛЕТЧАТЫЕ ПОЛЯ + ОТВЕТЫ ===
    const sheet2 = document.createElement('div');
    sheet2.className = 'a4-sheet';

    sheet2.innerHTML =
        '<div class="a4-header">' +
            '<div><strong>' + paper.exam_title + '. ' + paper.subject_title + '.</strong></div>' +
            '<div class="a4-header-box">Код участника<br><strong>' + participantCode + '</strong></div>' +
        '</div>';

    tasks.forEach((t, idx) => {
        const item = document.createElement('div');
        item.className = 'a4-task-item';

        const head = document.createElement('div');
        head.className = 'a4-task-head';
        head.innerHTML = '<span class="a4-circle-num">' + t.num + '</span><div>' + t.text + '</div>';
        item.appendChild(head);

        const body = document.createElement('div');
        body.className = 'a4-task-body';

        // Пунктирный квадрат балла слева (учитель может кликнуть и изменить балл)
        const expBox = document.createElement('div');
        expBox.className = 'a4-expert-box';
        const curScore = attempt && attempt.scores_json ? attempt.scores_json[idx] : '';
        expBox.textContent = curScore !== undefined && curScore !== '' ? curScore : '';
        if (isStaff() && attempt) {
            expBox.style.cursor = 'pointer';
            expBox.title = 'Нажмите, чтобы выставить/изменить балл (макс. ' + t.max_score + ')';
            expBox.onclick = () => overrideTaskScore(attempt, idx, t.max_score);
        }
        body.appendChild(expBox);

        // Поле "Ответ:"
        const ansWrap = document.createElement('div');
        ansWrap.className = 'a4-answer-area';
        ansWrap.innerHTML = '<span>Ответ:</span>';
        const ansInp = document.createElement('input');
        ansInp.type = 'text';
        ansInp.className = 'a4-answer-input exam-ans-inp';
        ansInp.setAttribute('data-idx', idx);
        ansInp.value = attempt && attempt.answers_json && attempt.answers_json[idx] ? attempt.answers_json[idx] : '';
        if (isStaff()) ansInp.readOnly = true;
        ansWrap.appendChild(ansInp);
        body.appendChild(ansWrap);

        // Клетчатое поле для решения / черновика справа
        const gridArea = document.createElement('textarea');
        gridArea.className = 'a4-grid-draft exam-draft-inp';
        gridArea.setAttribute('data-idx', idx);
        gridArea.placeholder = 'Поле для решения / черновика...';
        gridArea.value = attempt && attempt.drafts_json && attempt.drafts_json[idx] ? attempt.drafts_json[idx] : '';
        if (isStaff()) gridArea.readOnly = true;
        body.appendChild(gridArea);

        item.appendChild(body);
        sheet2.appendChild(item);
    });

    container.appendChild(sheet2);
}

async function submitStudentExam() {
    const paper = allPapers.find(p => p.id === activePaperId);
    if (!paper) return;

    const answers = {};
    const drafts = {};
    const scores = {};
    let totalScore = 0;
    let maxTotal = 0;

    document.querySelectorAll('.exam-ans-inp').forEach(inp => {
        const idx = inp.getAttribute('data-idx');
        answers[idx] = inp.value.trim();
    });
    document.querySelectorAll('.exam-draft-inp').forEach(inp => {
        const idx = inp.getAttribute('data-idx');
        drafts[idx] = inp.value;
    });

    paper.tasks_json.forEach((t, idx) => {
        const maxS = parseFloat(t.max_score) || 1;
        maxTotal += maxS;
        const userAns = (answers[idx] || '').toLowerCase().replaceAll(' ', '');
        const rightAns = (t.correct_answer || '').toLowerCase().replaceAll(' ', '');

        if (rightAns && userAns === rightAns) {
            scores[idx] = maxS;
            totalScore += maxS;
        } else {
            scores[idx] = 0;
        }
    });

    const btn = document.getElementById('btn-submit-exam');
    btn.disabled = true;
    btn.textContent = 'Сохранение...';

    const { error } = await supabaseClient.from('exam_attempts').upsert(
        new Array({
            paper_id: paper.id,
            student_id: currentProfile.id,
            answers_json: answers,
            drafts_json: drafts,
            scores_json: scores,
            total_score: totalScore,
            max_total_score: maxTotal,
            submitted_at: new Date().toISOString()
        }),
        { onConflict: 'paper_id,student_id' }
    );

    btn.disabled = false;
    btn.textContent = 'Сдать работу на проверку';

    if (error) return alert('Ошибка сдачи работы: ' + error.message);

    alert('Работа успешно сдана! Автоматически начислено баллов: ' + totalScore + ' из ' + maxTotal);
    await refreshExamsData();
    renderA4Sheets();
}

async function overrideTaskScore(attempt, taskIdx, maxScore) {
    const cur = attempt.scores_json[taskIdx] ?? 0;
    const val = prompt('Балл за задание (от 0 до ' + maxScore + '):', cur);
    if (val === null) return;

    const num = parseFloat(val);
    if (isNaN(num) || num < 0) return alert('Введите корректное число!');

    const updatedScores = Object.assign({}, attempt.scores_json);
    updatedScores[taskIdx] = num;

    let newTotal = 0;
    Object.values(updatedScores).forEach(v => {
        const n = parseFloat(v);
        if (!isNaN(n)) newTotal += n;
    });

    await supabaseClient
        .from('exam_attempts')
        .update({ scores_json: updatedScores, total_score: newTotal })
        .eq('id', attempt.id);

    await refreshExamsData();
    renderA4Sheets();
}

