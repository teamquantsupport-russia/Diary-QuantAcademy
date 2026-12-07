const SUPABASE_URL = 'https://' + 'snawexvsgtzdkugjxuwd' + '.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNuYXdleHZzZ3R6ZGt1Z2p4dXdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDA1MzMsImV4cCI6MjExMjIxNjUzM30.G9rMq6HI9LghVHoNfMO3IRGADQ0ZAGtGGONZBxcIaGw';

let supabaseClient;
let currentProfile = null;
let allClasses = new Array();
let allSubjects = new Array();
let allUsers = new Array();
let allHomeworks = new Array();
let allSubmissions = new Array();
let activeSubmitHwId = null;

const sdkScript = document.createElement('script');
sdkScript.src = 'https://' + 'cdn.jsdelivr.net' + '/npm/' + '@supabase/supabase-js@2';
sdkScript.onload = () => {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    initHomeworkPage();
};
document.head.appendChild(sdkScript);

function initHomeworkPage() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    document.getElementById('hw-due-date').valueAsDate = tomorrow;

    supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if (!session) {
            window.location.href = 'index.html';
            return;
        }
        document.getElementById('loading-box').classList.add('hidden');
        document.getElementById('hw-app').classList.remove('hidden');
        await loadHwContext(session.user);
    });
}

async function signOutHw() {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
}

function isStaff() {
    return currentProfile && (currentProfile.role === 'teacher' || currentProfile.role === 'director');
}

async function uploadImageToBucket(fileInputId, folderName) {
    const input = document.getElementById(fileInputId);
    if (!input || !input.files || !input.files.length) return null;

    const file = input.files.item(0);
    const ext = file.name.split('.').pop() || 'jpg';
    const filePath = folderName + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;

    const { error } = await supabaseClient.storage.from('hw-files').upload(filePath, file);
    if (error) {
        alert('Ошибка загрузки фото: ' + error.message);
        return null;
    }

    const { data } = supabaseClient.storage.from('hw-files').getPublicUrl(filePath);
    return data.publicUrl;
}

async function loadHwContext(user) {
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

    document.getElementById('hw-user-title').textContent = profile.full_name;
    const badge = document.getElementById('hw-role-badge');
    badge.className = 'badge ' + profile.role;
    badge.textContent = profile.role === 'director' ? 'Директор' : (profile.role === 'teacher' ? 'Учитель' : 'Студент');

    const classBadge = document.getElementById('hw-class-badge');
    const userCls = allClasses.find(c => c.id === profile.class_id);

    if (isStaff()) {
        document.getElementById('hw-staff-bar').classList.remove('hidden');
        document.getElementById('hw-add-card').classList.remove('hidden');
        classBadge.classList.add('hidden');

        const { data: usersData } = await supabaseClient.from('profiles').select('*').order('full_name');
        allUsers = usersData || new Array();

        const classSel = document.getElementById('hw-class-select');
        classSel.innerHTML = '';
        allClasses.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name;
            classSel.appendChild(opt);
        });
    } else {
        document.getElementById('hw-staff-bar').classList.add('hidden');
        document.getElementById('hw-add-card').classList.add('hidden');
        if (userCls) {
            classBadge.textContent = userCls.name;
            classBadge.classList.remove('hidden');
        }
    }

    updateSubjectsDropdowns();
    await refreshHomeworkData();
}

function getActiveClassId() {
    if (isStaff()) {
        return parseInt(document.getElementById('hw-class-select').value, 10);
    }
    return currentProfile.class_id;
}

function onHwClassChange() {
    updateSubjectsDropdowns();
    renderHomeworkList();
}

function updateSubjectsDropdowns() {
    const classId = getActiveClassId();
    const classSubjects = allSubjects.filter(s => s.class_id === classId);

    const addSel = document.getElementById('hw-subject-select');
    const filterSel = document.getElementById('hw-filter-subject');

    if (addSel) {
        addSel.innerHTML = '';
        if (!classSubjects.length) {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = 'Нет предметов у этой группы';
            addSel.appendChild(opt);
        } else {
            classSubjects.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.name;
                opt.textContent = s.name;
                addSel.appendChild(opt);
            });
        }
    }

    if (filterSel) {
        filterSel.innerHTML = '<option value="ALL">Все предметы</option>';
        classSubjects.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.name;
            opt.textContent = s.name;
            filterSel.appendChild(opt);
        });
    }
}

async function refreshHomeworkData() {
    const { data: hwData } = await supabaseClient
        .from('homework')
        .select('*')
        .order('due_date', { ascending: true })
        .order('created_at', { ascending: false });

    const { data: subData } = await supabaseClient
        .from('homework_submissions')
        .select('*');

    allHomeworks = hwData || new Array();
    allSubmissions = subData || new Array();
    renderHomeworkList();
}

async function addHomework() {
    const classId = getActiveClassId();
    const subject = document.getElementById('hw-subject-select').value;
    const dueDate = document.getElementById('hw-due-date').value;
    const taskText = document.getElementById('hw-task-text').value.trim();
    const materialUrl = document.getElementById('hw-material-url').value.trim();

    if (!classId || !subject) return alert('Выберите группу и предмет!');
    if (!dueDate || !taskText) return alert('Укажите дату сдачи и текст задания!');

    const btn = document.getElementById('btn-publish-hw');
    btn.disabled = true;
    btn.textContent = 'Публикация...';

    const imageUrl = await uploadImageToBucket('hw-image-file', 'tasks');

    const { error } = await supabaseClient.from('homework').insert(new Array({
        class_id: classId,
        subject: subject,
        due_date: dueDate,
        task_text: taskText,
        material_url: materialUrl || null,
        image_url: imageUrl || null,
        created_by: currentProfile.id
    }));

    btn.disabled = false;
    btn.textContent = 'Опубликовать задание';

    if (error) return alert('Ошибка сохранения: ' + error.message);

    document.getElementById('hw-task-text').value = '';
    document.getElementById('hw-material-url').value = '';
    document.getElementById('hw-image-file').value = '';
    await refreshHomeworkData();
}

async function deleteHomework(id) {
    if (!confirm('Удалить это домашнее задание и все ответы по нему?')) return;
    await supabaseClient.from('homework').delete().eq('id', id);
    await refreshHomeworkData();
}

function formatRuDate(dateStr) {
    const parts = dateStr.split('-');
    return parts.at(2) + '.' + parts.at(1) + '.' + parts.at(0);
}

function createImagePreview(url) {
    const wrap = document.createElement('div');
    wrap.style.marginTop = '8px';
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';

    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Фото';
    img.style.cssText = 'max-width: 260px; max-height: 180px; border-radius: 8px; border: 1px solid #d1d5db; object-fit: cover; cursor: zoom-in;';

    link.appendChild(img);
    wrap.appendChild(link);
    return wrap;
}

function renderHomeworkList() {
    const container = document.getElementById('hw-list-container');
    container.innerHTML = '';

    const classId = getActiveClassId();
    const filterSubj = document.getElementById('hw-filter-subject').value;
    const hideDone = document.getElementById('hw-hide-done').checked;

    let items = allHomeworks.filter(h => h.class_id === classId);
    if (filterSubj !== 'ALL') {
        items = items.filter(h => h.subject === filterSubj);
    }

    if (hideDone && !isStaff()) {
        items = items.filter(h => {
            const sub = allSubmissions.find(s => s.homework_id === h.id && s.student_id === currentProfile.id);
            return !sub || sub.status !== 'accepted';
        });
    }

    if (!items.length) {
        const emptyCard = document.createElement('div');
        emptyCard.className = 'card';
        emptyCard.style.color = '#6b7280';
        emptyCard.textContent = 'Актуальных домашних заданий по выбранным фильтрам нет.';
        container.appendChild(emptyCard);
        return;
    }

    items.forEach(hw => {
        const mySub = !isStaff() ? allSubmissions.find(s => s.homework_id === hw.id && s.student_id === currentProfile.id) : null;
        const isAccepted = mySub && mySub.status === 'accepted';

        const card = document.createElement('div');
        card.className = 'card';
        card.style.cssText = 'display:flex; justify-content:space-between; align-items:flex-start; gap:16px; border-left: 5px solid ' + (isAccepted ? '#10b981' : '#2563eb') + ';';

        const left = document.createElement('div');
        left.style.flex = '1';

        const topRow = document.createElement('div');
        topRow.style.cssText = 'display:flex; align-items:center; gap:10px; margin-bottom:6px; flex-wrap:wrap;';

        const subjBadge = document.createElement('span');
        subjBadge.className = 'badge';
        subjBadge.style.cssText = 'background:#fef08a; color:#111827; font-size:13px;';
        subjBadge.textContent = hw.subject;
        topRow.appendChild(subjBadge);

        const dateSpan = document.createElement('span');
        dateSpan.style.cssText = 'font-size:13px; color:#6b7280; font-weight:600;';
        dateSpan.textContent = 'Сдать к: ' + formatRuDate(hw.due_date);
        topRow.appendChild(dateSpan);

        left.appendChild(topRow);

        const taskP = document.createElement('p');
        taskP.style.cssText = 'font-size:16px; line-height:1.4; margin:6px 0;';
        taskP.textContent = hw.task_text;
        left.appendChild(taskP);

        if (hw.material_url) {
            const link = document.createElement('a');
            link.href = hw.material_url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.style.cssText = 'display:inline-block; margin-top:4px; color:#2563eb; font-weight:600; font-size:14px; text-decoration:underline;';
            link.textContent = 'Открыть прикрепленный материал ↗';
            left.appendChild(link);
        }

        if (hw.image_url) {
            left.appendChild(createImagePreview(hw.image_url));
        }

        if (!isStaff() && mySub) {
            const statusBox = document.createElement('div');
            statusBox.style.cssText = 'margin-top:10px; padding:8px 12px; border-radius:6px; font-size:13px; background:#f9fafb; border:1px solid #e5e7eb;';
            const statusText = mySub.status === 'accepted' ? 'Принято преподавателем' : (mySub.status === 'rejected' ? 'На доработку' : 'Отправлено на проверку');
            const statusColor = mySub.status === 'accepted' ? '#059669' : (mySub.status === 'rejected' ? '#dc2626' : '#d97706');

            const stTitle = document.createElement('div');
            stTitle.style.cssText = 'font-weight:700; color:' + statusColor + ';';
            stTitle.textContent = 'Статус: ' + statusText;
            statusBox.appendChild(stTitle);

            if (mySub.teacher_comment) {
                const cmt = document.createElement('div');
                cmt.style.marginTop = '4px';
                cmt.textContent = 'Комментарий учителя: ' + mySub.teacher_comment;
                statusBox.appendChild(cmt);
            }
            left.appendChild(statusBox);
        }

        card.appendChild(left);

        const right = document.createElement('div');
        right.style.cssText = 'display:flex; flex-direction:column; align-items:flex-end; gap:8px; min-width:150px;';

        if (isStaff()) {
            const subsCount = allSubmissions.filter(s => s.homework_id === hw.id).length;
            const revBtn = document.createElement('button');
            revBtn.textContent = 'Сданные работы (' + subsCount + ')';
            revBtn.style.cssText = 'background:#10b981; padding:7px 12px; font-size:13px; width:100%;';
            revBtn.onclick = () => openReviewModal(hw.id);
            right.appendChild(revBtn);

            const delBtn = document.createElement('button');
            delBtn.textContent = 'Удалить';
            delBtn.style.cssText = 'background:#ef4444; padding:5px 10px; font-size:12px; width:100%;';
            delBtn.onclick = () => deleteHomework(hw.id);
            right.appendChild(delBtn);
        } else {
            const subBtn = document.createElement('button');
            subBtn.textContent = mySub ? 'Изменить ответ' : 'Сдать работу';
            subBtn.style.cssText = 'background:' + (isAccepted ? '#64748b' : '#2563eb') + '; padding:8px 14px; font-size:13px; width:100%;';
            subBtn.onclick = () => openSubmitModal(hw.id);
            right.appendChild(subBtn);
        }

        card.appendChild(right);
        container.appendChild(card);
    });
}

function openSubmitModal(hwId) {
    activeSubmitHwId = hwId;
    const hw = allHomeworks.find(h => h.id === hwId);
    const existing = allSubmissions.find(s => s.homework_id === hwId && s.student_id === currentProfile.id);

    document.getElementById('submit-modal-title').textContent = 'Сдача ДЗ: ' + hw.subject + ' (' + formatRuDate(hw.due_date) + ')';
    document.getElementById('sub-answer-text').value = existing && existing.answer_text ? existing.answer_text : '';
    document.getElementById('sub-image-file').value = '';

    const imgWrap = document.getElementById('sub-existing-img-wrap');
    imgWrap.innerHTML = '';
    if (existing && existing.image_url) {
        const lbl = document.createElement('div');
        lbl.style.cssText = 'font-size:12px; color:#6b7280; margin-top:4px;';
        lbl.textContent = 'Текущее прикрепленное фото:';
        imgWrap.appendChild(lbl);
        imgWrap.appendChild(createImagePreview(existing.image_url));
    }

    document.getElementById('submit-modal').classList.remove('hidden');
}

function closeSubmitModal() {
    document.getElementById('submit-modal').classList.add('hidden');
}

async function submitHomeworkAnswer() {
    const answerText = document.getElementById('sub-answer-text').value.trim();
    const existing = allSubmissions.find(s => s.homework_id === activeSubmitHwId && s.student_id === currentProfile.id);

    const btn = document.getElementById('btn-send-sub');
    btn.disabled = true;
    btn.textContent = 'Отправка...';

    const uploadedUrl = await uploadImageToBucket('sub-image-file', 'submissions');
    const finalImageUrl = uploadedUrl || (existing ? existing.image_url : null);

    if (!answerText && !finalImageUrl) {
        btn.disabled = false;
        btn.textContent = 'Отправить на проверку';
        return alert('Напишите текст ответа или прикрепите фотографию!');
    }

    const { error } = await supabaseClient.from('homework_submissions').upsert(
        new Array({
            homework_id: activeSubmitHwId,
            student_id: currentProfile.id,
            answer_text: answerText || null,
            image_url: finalImageUrl,
            status: 'submitted',
            updated_at: new Date().toISOString()
        }),
        { onConflict: 'homework_id,student_id' }
    );

    btn.disabled = false;
    btn.textContent = 'Отправить на проверку';

    if (error) return alert('Ошибка отправки: ' + error.message);

    closeSubmitModal();
    await refreshHomeworkData();
}

function openReviewModal(hwId) {
    const hw = allHomeworks.find(h => h.id === hwId);
    const classStudents = allUsers.filter(u => u.role === 'student' && u.class_id === hw.class_id);
    const subs = allSubmissions.filter(s => s.homework_id === hwId);

    document.getElementById('review-modal-title').textContent = 'Проверка: ' + hw.subject + ' (' + formatRuDate(hw.due_date) + ')';
    const container = document.getElementById('review-list-container');
    container.innerHTML = '';

    if (!classStudents.length) {
        container.textContent = 'В этой группе нет зарегистрированных студентов.';
        document.getElementById('review-modal').classList.remove('hidden');
        return;
    }

    classStudents.forEach(st => {
        const sub = subs.find(s => s.student_id === st.id);
        const box = document.createElement('div');
        box.style.cssText = 'border:1px solid #e5e7eb; border-radius:8px; padding:14px; margin-bottom:12px; background:#f9fafb;';

        const header = document.createElement('div');
        header.style.cssText = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;';
        const nameSpan = document.createElement('strong');
        nameSpan.textContent = st.full_name;
        header.appendChild(nameSpan);

        const stBadge = document.createElement('span');
        stBadge.className = 'badge';
        if (!sub) {
            stBadge.style.cssText = 'background:#f3f4f6; color:#6b7280;';
            stBadge.textContent = 'Не сдано';
        } else if (sub.status === 'accepted') {
            stBadge.style.cssText = 'background:#d1fae5; color:#065f46;';
            stBadge.textContent = 'Принято';
        } else if (sub.status === 'rejected') {
            stBadge.style.cssText = 'background:#fee2e2; color:#991b1b;';
            stBadge.textContent = 'На доработку';
        } else {
            stBadge.style.cssText = 'background:#fef3c7; color:#92400e;';
            stBadge.textContent = 'Ожидает проверки';
        }
        header.appendChild(stBadge);
        box.appendChild(header);

        if (sub) {
            if (sub.answer_text) {
                const ansP = document.createElement('p');
                ansP.style.cssText = 'background:#fff; padding:8px 10px; border-radius:6px; border:1px solid #e5e7eb; font-size:14px; white-space:pre-wrap;';
                ansP.textContent = sub.answer_text;
                box.appendChild(ansP);
            }
            if (sub.image_url) {
                box.appendChild(createImagePreview(sub.image_url));
            }

            const ctrlRow = document.createElement('div');
            ctrlRow.style.cssText = 'display:flex; gap:8px; margin-top:10px; flex-wrap:wrap; align-items:center;';

            const cmtInput = document.createElement('input');
            cmtInput.type = 'text';
            cmtInput.placeholder = 'Комментарий ученику...';
            cmtInput.value = sub.teacher_comment || '';
            cmtInput.style.cssText = 'flex:1; min-width:180px; margin:0;';
            ctrlRow.appendChild(cmtInput);

            const accBtn = document.createElement('button');
            accBtn.textContent = 'Принять';
            accBtn.style.cssText = 'background:#10b981; padding:8px 12px; font-size:13px;';
            accBtn.onclick = () => gradeSubmission(sub.id, 'accepted', cmtInput.value, hwId);
            ctrlRow.appendChild(accBtn);

            const rejBtn = document.createElement('button');
            rejBtn.textContent = 'На доработку';
            rejBtn.style.cssText = 'background:#ef4444; padding:8px 12px; font-size:13px;';
            rejBtn.onclick = () => gradeSubmission(sub.id, 'rejected', cmtInput.value, hwId);
            ctrlRow.appendChild(rejBtn);

            box.appendChild(ctrlRow);
        }

        container.appendChild(box);
    });

    document.getElementById('review-modal').classList.remove('hidden');
}

function closeReviewModal() {
    document.getElementById('review-modal').classList.add('hidden');
}

async function gradeSubmission(subId, newStatus, commentText, hwId) {
    await supabaseClient
        .from('homework_submissions')
        .update({ status: newStatus, teacher_comment: commentText.trim() || null })
        .eq('id', subId);

    await refreshHomeworkData();
    openReviewModal(hwId);
}
