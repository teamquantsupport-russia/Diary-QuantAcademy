const SUPABASE_URL = 'https://' + 'snawexvsgtzdkugjxuwd' + '.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNuYXdleHZzZ3R6ZGt1Z2p4dXdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDA1MzMsImV4cCI6MjExMjIxNjUzM30.G9rMq6HI9LghVHoNfMO3IRGADQ0ZAGtGGONZBxcIaGw';

let supabaseClient;
let currentProfile = null;
let allClasses = new Array();
let allNews = new Array();
let myNotifications = new Array();

const sdkScript = document.createElement('script');
sdkScript.src = 'https://' + 'cdn.jsdelivr.net' + '/npm/' + '@supabase/supabase-js@2';
sdkScript.onload = () => {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    initNewsPage();
};
document.head.appendChild(sdkScript);

async function initNewsPage() {
    if (localStorage.getItem('qa_dark_theme') === '1') {
        document.body.classList.add('dark-theme');
        const tBtn = document.getElementById('theme-toggle-btn');
        if (tBtn) tBtn.textContent = '☀️';
    }
    updatePushButtonVisibility();

    const { data } = await supabaseClient.auth.getSession();
    if (!data || !data.session) {
        const box = document.getElementById('loading-box');
        if (box) {
            box.innerHTML = '<h3>Вы не авторизованы</h3><p style="margin:10px 0;">Сначала войдите в систему на главной странице.</p><a href="index.html"><button>Перейти ко входу</button></a>';
        }
        return;
    }

    document.getElementById('loading-box').classList.add('hidden');
    document.getElementById('news-app').classList.remove('hidden');
    await loadNewsContext(data.session.user);
}


function toggleTheme() {
    const isDark = document.body.classList.toggle('dark-theme');
    localStorage.setItem('qa_dark_theme', isDark ? '1' : '0');
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) btn.textContent = isDark ? '☀️' : '🌙';
}

async function signOutNews() {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
}

function isStaff() {
    return currentProfile && (currentProfile.role === 'teacher' || currentProfile.role === 'director');
}

async function loadNewsContext(user) {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('id', user.id).single();
    if (!profile) {
        window.location.href = 'index.html';
        return;
    }
    currentProfile = profile;

    const { data: classesData } = await supabaseClient.from('classes').select('*').order('name');
    allClasses = classesData || new Array();

    document.getElementById('news-user-title').textContent = profile.full_name;
    const badge = document.getElementById('news-role-badge');
    badge.className = 'badge ' + profile.role;
    badge.textContent = profile.role === 'director' ? 'Директор' : (profile.role === 'teacher' ? 'Учитель' : 'Студент');

    if (isStaff()) {
        document.getElementById('news-add-card').classList.remove('hidden');
        const targetSel = document.getElementById('news-target-class');
        targetSel.innerHTML = '<option value="ALL">Для всей академии (все группы)</option>';
        allClasses.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = 'Только группа: ' + c.name;
            targetSel.appendChild(opt);
        });
    }

    await refreshNews();
    await loadNotifications();
    subscribeRealtimeNotifications();
}

async function uploadNewsImage() {
    const input = document.getElementById('news-image-file');
    if (!input || !input.files || !input.files.length) return null;

    const file = input.files.item(0);
    const ext = file.name.split('.').pop() || 'jpg';
    const filePath = 'news/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;

    const { error } = await supabaseClient.storage.from('hw-files').upload(filePath, file);
    if (error) {
        alert('Ошибка загрузки картинки: ' + error.message);
        return null;
    }
    const { data } = supabaseClient.storage.from('hw-files').getPublicUrl(filePath);
    return data.publicUrl;
}

async function publishNews() {
    const title = document.getElementById('news-title-input').value.trim();
    const body = document.getElementById('news-body-input').value.trim();
    const targetVal = document.getElementById('news-target-class').value;

    if (!title || !body) return alert('Введите заголовок и текст новости!');

    const btn = document.getElementById('btn-publish-news');
    btn.disabled = true;
    btn.textContent = 'Публикация...';

    const imageUrl = await uploadNewsImage();
    const targetClassId = targetVal === 'ALL' ? null : parseInt(targetVal, 10);

    const { error } = await supabaseClient.from('news').insert(new Array({
        title: title,
        body: body,
        image_url: imageUrl || null,
        target_class_id: targetClassId,
        author_name: currentProfile.full_name
    }));

    btn.disabled = false;
    btn.textContent = 'Опубликовать новость';

    if (error) return alert('Ошибка публикации: ' + error.message);

    let query = supabaseClient.from('profiles').select('id');
    if (targetClassId !== null) {
        query = query.eq('class_id', targetClassId);
    }
    const { data: recipients } = await query;
    if (recipients) {
        const notifsToInsert = recipients
            .filter(r => r.id !== currentProfile.id)
            .map(r => ({
                user_id: r.id,
                title: 'Новость: ' + title,
                body: body.slice(0, 90) + (body.length > 90 ? '...' : ''),
                link_url: 'news.html'
            }));
        if (notifsToInsert.length) {
            await supabaseClient.from('notifications').insert(notifsToInsert);
        }
    }

    document.getElementById('news-title-input').value = '';
    document.getElementById('news-body-input').value = '';
    document.getElementById('news-image-file').value = '';
    await refreshNews();
}
async function deleteNews(id) {
    if (!confirm('Удалить эту новость?')) return;
    await supabaseClient.from('news').delete().eq('id', id);
    await refreshNews();
}

async function refreshNews() {
    const { data } = await supabaseClient.from('news').select('*').order('created_at', { ascending: false });
    allNews = data || new Array();
    renderNewsList();
}

function renderNewsList() {
    const container = document.getElementById('news-list-container');
    container.innerHTML = '';

    if (!allNews.length) {
        const empty = document.createElement('div');
        empty.className = 'card';
        empty.style.color = '#6b7280';
        empty.textContent = 'Новостей и объявлений пока нет.';
        container.appendChild(empty);
        return;
    }

    allNews.forEach(item => {
        const card = document.createElement('div');
        card.className = 'card';

        const topRow = document.createElement('div');
        topRow.style.cssText = 'display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:10px;';

        const metaWrap = document.createElement('div');
        const h3 = document.createElement('h3');
        h3.style.marginBottom = '4px';
        h3.textContent = item.title;
        metaWrap.appendChild(h3);

        const subInfo = document.createElement('div');
        subInfo.style.cssText = 'font-size:12px; color:#6b7280; display:flex; gap:10px; align-items:center; flex-wrap:wrap;';

        const dt = new Date(item.created_at);
        const dateSpan = document.createElement('span');
        dateSpan.textContent = dt.toLocaleDateString('ru-RU') + ' в ' + dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) + ' • ' + item.author_name;
        subInfo.appendChild(dateSpan);

        const scopeBadge = document.createElement('span');
        scopeBadge.className = 'badge';
        if (item.target_class_id === null) {
            scopeBadge.style.cssText = 'background:#dbeafe; color:#1e40af;';
            scopeBadge.textContent = 'Для всей академии';
        } else {
            const cls = allClasses.find(c => c.id === item.target_class_id);
            scopeBadge.style.cssText = 'background:#fef3c7; color:#92400e;';
            scopeBadge.textContent = 'Группа: ' + (cls ? cls.name : 'ID ' + item.target_class_id);
        }
        subInfo.appendChild(scopeBadge);
        metaWrap.appendChild(subInfo);
        topRow.appendChild(metaWrap);

        if (isStaff()) {
            const delBtn = document.createElement('button');
            delBtn.textContent = 'Удалить';
            delBtn.style.cssText = 'background:#ef4444; padding:5px 10px; font-size:12px;';
            delBtn.onclick = () => deleteNews(item.id);
            topRow.appendChild(delBtn);
        }

        card.appendChild(topRow);

        const bodyP = document.createElement('p');
        bodyP.style.cssText = 'font-size:15px; line-height:1.5; white-space:pre-wrap; margin-top:8px;';
        bodyP.textContent = item.body;
        card.appendChild(bodyP);

        if (item.image_url) {
            const imgLink = document.createElement('a');
            imgLink.href = item.image_url;
            imgLink.target = '_blank';
            const img = document.createElement('img');
            img.src = item.image_url;
            img.style.cssText = 'max-width:100%; max-height:360px; border-radius:8px; margin-top:12px; border:1px solid #d1d5db; object-fit:contain;';
            imgLink.appendChild(img);
            card.appendChild(imgLink);
        }

        container.appendChild(card);
    });
}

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
