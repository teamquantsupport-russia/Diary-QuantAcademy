const SUPABASE_URL = 'https://' + 'snawexvsgtzdkugjxuwd' + '.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNuYXdleHZzZ3R6ZGt1Z2p4dXdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDA1MzMsImV4cCI6MjExMjIxNjUzM30.G9rMq6HI9LghVHoNfMO3IRGADQ0ZAGtGGONZBxcIaGw';

let supabaseClient;
let currentProfile = null;
let allClasses = new Array();
let chatMessages = new Array();
let myNotifications = new Array();
let chatChannel = null;
let notifSubscribed = false;

const sdkScript = document.createElement('script');
sdkScript.src = 'https://' + 'cdn.jsdelivr.net' + '/npm/' + '@supabase/supabase-js@2';
sdkScript.onload = () => {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    initChatPage();
};
document.head.appendChild(sdkScript);

async function initChatPage() {
    if (localStorage.getItem('qa_dark_theme') === '1') {
        document.body.classList.add('dark-theme');
        const tBtn = document.getElementById('theme-toggle-btn');
        if (tBtn) tBtn.textContent = '☀️';
    }
    updatePushButtonVisibility();

    const { data, error } = await supabaseClient.auth.getSession();
    if (error || !data || !data.session) {
        const box = document.getElementById('loading-box');
        if (box) {
            box.innerHTML = '<h3>Нет активной сессии</h3><p style="margin:10px 0;">Войдите в аккаунт на главной странице.</p><a href="index.html"><button>На главную</button></a>';
        }
        return;
    }

    document.getElementById('loading-box').classList.add('hidden');
    document.getElementById('chat-app').classList.remove('hidden');
    await loadChatContext(data.session.user);
}

function toggleTheme() {
    const isDark = document.body.classList.toggle('dark-theme');
    localStorage.setItem('qa_dark_theme', isDark ? '1' : '0');
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) btn.textContent = isDark ? '☀️' : '🌙';
}

async function signOutChat() {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
}

function isStaff() {
    return currentProfile && (currentProfile.role === 'teacher' || currentProfile.role === 'director');
}

function getActiveClassId() {
    if (isStaff()) {
        const val = document.getElementById('chat-class-select')?.value;
        return val ? parseInt(val, 10) : null;
    }
    return currentProfile ? currentProfile.class_id : null;
}

async function loadChatContext(user) {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('id', user.id).single();
    if (!profile) return;
    currentProfile = profile;

    const { data: classesData } = await supabaseClient.from('classes').select('*').order('name');
    allClasses = classesData || new Array();

    document.getElementById('chat-user-title').textContent = profile.full_name;
    const badge = document.getElementById('chat-role-badge');
    badge.className = 'badge ' + profile.role;
    badge.textContent = profile.role === 'director' ? 'Директор' : (profile.role === 'teacher' ? 'Учитель' : 'Студент');

    const classBadge = document.getElementById('chat-class-badge');
    const userCls = allClasses.find(c => c.id === profile.class_id);

    if (isStaff()) {
        document.getElementById('chat-staff-bar').classList.remove('hidden');
        classBadge.classList.add('hidden');

        const classSel = document.getElementById('chat-class-select');
        classSel.innerHTML = '';
        allClasses.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name;
            classSel.appendChild(opt);
        });
    } else {
        document.getElementById('chat-staff-bar').classList.add('hidden');
        if (userCls) {
            classBadge.textContent = userCls.name;
            classBadge.classList.remove('hidden');
        }
    }

    await switchGroupChat();
    await loadNotifications();
    subscribeRealtimeNotifications();
}

async function onChatClassChange() {
    await switchGroupChat();
}

async function switchGroupChat() {
    const classId = getActiveClassId();
    const box = document.getElementById('chat-messages-box');
    if (!classId) {
        box.textContent = 'Вы не привязаны ни к одной учебной группе.';
        return;
    }

    const { data } = await supabaseClient
        .from('group_messages')
        .select('*')
        .eq('class_id', classId)
        .order('created_at', { ascending: true })
        .limit(100);

    chatMessages = data || new Array();
    renderChatMessages();

    if (chatChannel) {
        await supabaseClient.removeChannel(chatChannel);
    }

    chatChannel = supabaseClient
        .channel('chat_grp_' + classId + '_' + Date.now())
        .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'group_messages',
            filter: 'class_id=eq.' + classId
        }, async () => {
            const { data: fresh } = await supabaseClient
                .from('group_messages')
                .select('*')
                .eq('class_id', classId)
                .order('created_at', { ascending: true })
                .limit(100);
            chatMessages = fresh || new Array();
            renderChatMessages();
        })
        .subscribe();
}
function onChatFileSelected() {
    const input = document.getElementById('chat-image-input');
    const lbl = document.getElementById('chat-file-label');
    if (input && input.files && input.files.length) {
        lbl.textContent = 'Прикреплено фото: ' + input.files.item(0).name;
    } else {
        lbl.textContent = '';
    }
}

async function uploadChatImage() {
    const input = document.getElementById('chat-image-input');
    if (!input || !input.files || !input.files.length) return null;

    const file = input.files.item(0);
    const ext = file.name.split('.').pop() || 'jpg';
    const filePath = 'chat/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;

    const { error } = await supabaseClient.storage.from('hw-files').upload(filePath, file);
    if (error) {
        alert('Ошибка загрузки фото: ' + error.message);
        return null;
    }
    const { data } = supabaseClient.storage.from('hw-files').getPublicUrl(filePath);
    return data.publicUrl;
}

async function sendChatMessage() {
    const classId = getActiveClassId();
    const textInput = document.getElementById('chat-text-input');
    const textVal = textInput.value.trim();
    const fileInput = document.getElementById('chat-image-input');
    const hasFile = fileInput && fileInput.files && fileInput.files.length > 0;

    if (!classId) return alert('Выберите группу!');
    if (!textVal && !hasFile) return;

    const btn = document.getElementById('btn-send-chat');
    btn.disabled = true;
    btn.textContent = '...';

    const imageUrl = await uploadChatImage();

    const { error } = await supabaseClient.from('group_messages').insert(new Array({
        class_id: classId,
        sender_id: currentProfile.id,
        sender_name: currentProfile.full_name,
        sender_role: currentProfile.role,
        message_text: textVal || null,
        image_url: imageUrl || null
    }));

    btn.disabled = false;
    btn.textContent = 'Отправить';

    if (error) return alert('Ошибка отправки: ' + error.message);

    textInput.value = '';
    if (fileInput) fileInput.value = '';
    document.getElementById('chat-file-label').textContent = '';
}

async function deleteChatMessage(msgId) {
    if (!confirm('Удалить это сообщение?')) return;
    await supabaseClient.from('group_messages').delete().eq('id', msgId);
}

function renderChatMessages() {
    const box = document.getElementById('chat-messages-box');
    if (!box) return;
    box.innerHTML = '';

    if (!chatMessages.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'text-align:center; color:#64748b; margin:auto;';
        empty.textContent = 'В чате этой группы пока нет сообщений. Напишите первым!';
        box.appendChild(empty);
        return;
    }

    chatMessages.forEach(msg => {
        const isMine = currentProfile && msg.sender_id === currentProfile.id;
        const div = document.createElement('div');
        div.className = 'chat-msg' + (isMine ? ' mine' : '');

        const header = document.createElement('div');
        header.className = 'chat-msg-header';

        const nameSpan = document.createElement('span');
        nameSpan.textContent = msg.sender_name;
        header.appendChild(nameSpan);

        if (msg.sender_role === 'teacher' || msg.sender_role === 'director') {
            const roleTag = document.createElement('span');
            roleTag.className = 'badge ' + msg.sender_role;
            roleTag.style.cssText = 'font-size:10px; padding:1px 6px;';
            roleTag.textContent = msg.sender_role === 'director' ? 'Директор' : 'Учитель';
            header.appendChild(roleTag);
        }

        if (isMine || isStaff()) {
            const delBtn = document.createElement('span');
            delBtn.textContent = '×';
            delBtn.title = 'Удалить';
            delBtn.style.cssText = 'margin-left:auto; cursor:pointer; color:#ef4444; font-size:16px; line-height:1;';
            delBtn.onclick = () => deleteChatMessage(msg.id);
            header.appendChild(delBtn);
        }

        div.appendChild(header);

        if (msg.message_text) {
            const textDiv = document.createElement('div');
            textDiv.className = 'chat-msg-text';
            textDiv.textContent = msg.message_text;
            div.appendChild(textDiv);
        }

        if (msg.image_url) {
            const link = document.createElement('a');
            link.href = msg.image_url;
            link.target = '_blank';
            const img = document.createElement('img');
            img.src = msg.image_url;
            img.style.cssText = 'max-width:260px; max-height:200px; border-radius:8px; margin-top:6px; border:1px solid #cbd5e1; display:block;';
            link.appendChild(img);
            div.appendChild(link);
        }

        const dt = new Date(msg.created_at);
        const timeDiv = document.createElement('div');
        timeDiv.className = 'chat-msg-time';
        timeDiv.textContent = dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) + ' • ' + dt.toLocaleDateString('ru-RU');
        div.appendChild(timeDiv);

        box.appendChild(div);
    });

    box.scrollTop = box.scrollHeight;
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
    }
}

function subscribeRealtimeNotifications() {
    if (!currentProfile || notifSubscribed) return;
    notifSubscribed = true;

    supabaseClient
        .channel('notifs_chat_' + currentProfile.id + '_' + Date.now())
        .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: 'user_id=eq.' + currentProfile.id
        }, payload => {
            loadNotifications();
            if ('Notification' in window && Notification.permission === 'granted') {
                const n = payload.new;
                new Notification(n.title, { body: n.body });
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
