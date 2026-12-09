const SUPABASE_URL = 'https://xoankesymozojgxcrhkl.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhvYW5rZXN5bW96b2pneGNyaGtsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2ODAwNDQsImV4cCI6MjExMjI1NjA0NH0.6A7LdgwWjIgOhDZ2-2is_6NslBRtf4K6qWgRqdOm-Kc';

// 通用写入函数
async function saveToSupabase(tableName, dataObj) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${tableName}`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify(dataObj)
    });
    if (res.ok) console.log(`成功写入 ${tableName} 表:`, dataObj);
    else console.error('写入失败:', await res.text());
  } catch (err) {
    console.error('网络请求异常:', err);
  }
}

// 通用查询函数
async function loadFromSupabase(tableName) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${tableName}?select=*&order=id.desc`, {
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`
    }
  });
  return await res.json();
}

// 1. 注册新账号
async function registerUser(phone, password, nickname) {
  if (!phone || !password) return { ok: false, msg: '手机号和密码不能为空' };
  const nick = (nickname || phone).trim();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/users`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal'
    },
    body: JSON.stringify({
      username: phone.trim(),
      nickname: nick,
      password: password.trim()
    })
  });
  if (res.ok) {
    localStorage.setItem('maolin_current_user', phone.trim());
    localStorage.setItem('maolin_current_nick', nick);
    return { ok: true, msg: '注册成功！' };
  }
  const errText = await res.text();
  if (errText.includes('duplicate') || errText.includes('23505')) {
    return { ok: false, msg: '该手机号已注册，请直接去登录！' };
  }
  return { ok: false, msg: '注册失败：' + errText };
}

// 2. 登录验证
async function loginUser(phone, password) {
  if (!phone || !password) return { ok: false, msg: '请输入手机号和密码' };
  const qUser = encodeURIComponent(phone.trim());
  const qPass = encodeURIComponent(password.trim());
  const res = await fetch(`${SUPABASE_URL}/rest/v1/users?username=eq.${qUser}&password=eq.${qPass}&select=*`, {
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`
    }
  });
  const list = await res.json();
  if (Array.isArray(list) && list.length > 0) {
    const nick = list[0].nickname || list[0].username;
    localStorage.setItem('maolin_current_user', list[0].username);
    localStorage.setItem('maolin_current_nick', nick);
    return { ok: true, msg: `欢迎回来，${nick}！` };
  }
  return { ok: false, msg: '手机号或密码错误（如未注册请先注册）' };
}

// 3. 仅把云端账号写入 Axure 原生全局变量（绝不劫持任何点击与页面跳转，完整保留 RP 所有原生功能）
(function injectAxureNativeVars() {
  const user = localStorage.getItem('maolin_current_user');
  const nick = localStorage.getItem('maolin_current_nick');
  if (!user || !nick) return;

  // 如果当前网址哈希里还没有带上 your_name，静默补进 URL 哈希供 Axure 原生脚本读取
  const hash = window.location.hash || '';
  if (!hash.includes('your_name=')) {
    const cleanHash = hash.replace(/^#/, '');
    const params = new URLSearchParams(cleanHash);
    params.set('your_name', nick);
    params.set('phone', user);
    params.set('CSUM', '1');
    history.replaceState(null, '', '#' + params.toString());
  }

  function syncNative() {
    try {
      if (window.$axure && typeof $axure.setGlobalVariable === 'function') {
        $axure.setGlobalVariable('your_name', nick);
        $axure.setGlobalVariable('phone', user);
      }
    } catch (e) {}
  }

  syncNative();
  window.addEventListener('DOMContentLoaded', syncNative);
  window.addEventListener('load', syncNative);
})();