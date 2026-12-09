const SUPABASE_URL = 'https://xoankesymozojgxcrhkl.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhvYW5rZXN5bW96b2pneGNyaGtsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2ODAwNDQsImV4cCI6MjExMjI1NjA0NH0.6A7LdgwWjIgOhDZ2-2is_6NslBRtf4K6qWgRqdOm-Kc';

// document.js 中定义的所有 Axure 全局变量
const AXURE_VAR_KEYS = [
  'onloadvariable',
  'shifoudenglujiance',
  'chongwumingcheng',
  'dljmsjh',
  'your_name',
  'dljmmm',
  'jiuzhushuliang',
  'lingyangshuliang',
  'chongwudanganceshizhi',
  'shenqing1shijian',
  'shenqing1mingcheng',
  'shenqing2shijian',
  'shenqing2mingcheng',
  'jiuzhu1shijian',
  'jiuzhu1mingcheng',
  'jiuzhu2mingcheng',
  'jiuzhu2shijian'
];

function getSavedAxureVars() {
  try {
    return JSON.parse(localStorage.getItem('maolin_axure_vars') || '{}');
  } catch (e) {
    return {};
  }
}

function saveAxureVar(name, value) {
  if (!name) return;
  const key = String(name).toLowerCase();
  if (!AXURE_VAR_KEYS.includes(key)) return;
  const saved = getSavedAxureVars();
  saved[key] = value === undefined || value === null ? '' : String(value);
  localStorage.setItem('maolin_axure_vars', JSON.stringify(saved));
}

function snapshotAllAxureVars() {
  try {
    if (!window.$axure || typeof $axure.getGlobalVariable !== 'function') return;
    const saved = getSavedAxureVars();
    let changed = false;
    AXURE_VAR_KEYS.forEach(k => {
      const val = $axure.getGlobalVariable(k);
      if (val !== undefined && val !== null && String(val) !== '' && saved[k] !== String(val)) {
        saved[k] = String(val);
        changed = true;
      }
    });
    if (changed) localStorage.setItem('maolin_axure_vars', JSON.stringify(saved));
  } catch (e) {}
}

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

// 同步写入当前页面与父框架（start.html iframe 模式）的所有 Axure 全局变量和 URL 哈希
function syncAxureUserVars(user, nick) {
  const saved = getSavedAxureVars();
  if (user && nick) {
    saved.shifoudenglujiance = '1';
    saved.your_name = nick;
    saved.dljmsjh = user;
    localStorage.setItem('maolin_axure_vars', JSON.stringify(saved));
  }

  // 1. 修正 URL 哈希（把所有已保存的全局变量补进哈希，供 Axure 初始化读取）
  try {
    const hash = window.location.hash || '';
    const cleanHash = hash.replace(/^#/, '');
    const params = new URLSearchParams(cleanHash);
    let hashChanged = false;

    Object.keys(saved).forEach(k => {
      const v = saved[k];
      if (v !== '' && !params.get(k)) {
        params.set(k, v);
        hashChanged = true;
      }
    });

    if (hashChanged) {
      params.set('CSUM', '1');
      history.replaceState(null, '', '#' + params.toString());
    }
  } catch (e) {}

  // 2. 写入 Axure 运行时全局变量，并劫持设值函数实现自动持久化
  const targets = [window];
  try {
    if (window.parent && window.parent !== window) targets.push(window.parent);
  } catch (e) {}

  targets.forEach(win => {
    try {
      if (!win.$axure) return;

      // 拦截 $axure.setGlobalVariable
      if (typeof win.$axure.setGlobalVariable === 'function' && !win.$axure.__maolinSetHooked) {
        const origSet = win.$axure.setGlobalVariable;
        win.$axure.setGlobalVariable = function(name, value) {
          saveAxureVar(name, value);
          return origSet.apply(this, arguments);
        };
        win.$axure.__maolinSetHooked = true;
      }

      // 拦截 Axure 内部动作实际调用的 globalVariableProvider.setVariableValue
      if (win.$axure.globalVariableProvider && typeof win.$axure.globalVariableProvider.setVariableValue === 'function' && !win.$axure.globalVariableProvider.__maolinHooked) {
        const origProviderSet = win.$axure.globalVariableProvider.setVariableValue;
        win.$axure.globalVariableProvider.setVariableValue = function(name, value) {
          saveAxureVar(name, value);
          return origProviderSet.apply(this, arguments);
        };
        win.$axure.globalVariableProvider.__maolinHooked = true;
      }

      // 将缓存的所有全局变量写回 Axure
      if (typeof win.$axure.setGlobalVariable === 'function') {
        Object.keys(saved).forEach(k => {
          if (saved[k] !== '') {
            win.$axure.setGlobalVariable(k, saved[k]);
          }
        });
      }
    } catch (e) {}
  });
}

// 1. 注册新账号
async function registerUser(phone, password, nickname) {
  if (!phone || !password) return { ok: false, msg: '手机号和密码不能为空' };
  const cleanPhone = String(phone).trim();
  const cleanPass = String(password).trim();
  const nick = (nickname ? String(nickname).trim() : '') || cleanPhone;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/users`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify({
        username: cleanPhone,
        nickname: nick,
        password: cleanPass
      })
    });

    if (res.ok) {
      localStorage.setItem('maolin_current_user', cleanPhone);
      localStorage.setItem('maolin_current_nick', nick);
      syncAxureUserVars(cleanPhone, nick);
      return { ok: true, msg: '注册成功！' };
    }

    const errText = await res.text();
    if (errText.includes('duplicate') || errText.includes('23505')) {
      return { ok: false, msg: '该手机号已注册，请直接去登录！' };
    }
    return { ok: false, msg: '注册失败：' + errText };
  } catch (err) {
    return { ok: false, msg: '网络请求失败，请检查网络或 Supabase 配置' };
  }
}

// 2. 登录验证
async function loginUser(phone, password) {
  if (!phone || !password) return { ok: false, msg: '请输入手机号和密码' };
  const cleanPhone = String(phone).trim();
  const cleanPass = String(password).trim();
  const qUser = encodeURIComponent(cleanPhone);
  const qPass = encodeURIComponent(cleanPass);

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/users?username=eq.${qUser}&password=eq.${qPass}&select=*`, {
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`
      }
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('Supabase 登录请求异常:', res.status, errText);
      return { ok: false, msg: `数据库请求失败 (${res.status})，请检查 Supabase users 表的 RLS 权限` };
    }

    const list = await res.json();
    if (Array.isArray(list) && list.length > 0) {
      const nick = list[0].nickname || list[0].username;
      localStorage.setItem('maolin_current_user', list[0].username);
      localStorage.setItem('maolin_current_nick', nick);
      syncAxureUserVars(list[0].username, nick);
      return { ok: true, msg: `欢迎回来，${nick}！` };
    }
    return { ok: false, msg: '手机号或密码错误（如未注册请先注册）' };
  } catch (err) {
    console.error('登录网络异常:', err);
    return { ok: false, msg: '网络异常，无法连接数据库' };
  }
}

// 退出登录
function logoutUser() {
  localStorage.removeItem('maolin_current_user');
  localStorage.removeItem('maolin_current_nick');
  localStorage.removeItem('maolin_axure_vars');
  try {
    if (window.$axure && typeof $axure.setGlobalVariable === 'function') {
      $axure.setGlobalVariable('shifoudenglujiance', '0');
      $axure.setGlobalVariable('your_name', '');
      $axure.setGlobalVariable('dljmsjh', '');
    }
  } catch (e) {}
}

// 3. 在 Axure 页面初始化前尽早注入全部全局变量，并在跳转前兜底保存
(function injectAxureNativeVars() {
  const user = localStorage.getItem('maolin_current_user');
  const nick = localStorage.getItem('maolin_current_nick');

  const run = () => syncAxureUserVars(user, nick);
  run();

  let attempts = 0;
  const timer = setInterval(() => {
    attempts++;
    run();
    if ((window.$axure && typeof $axure.setGlobalVariable === 'function') || attempts > 150) {
      clearInterval(timer);
    }
  }, 15);

  window.addEventListener('DOMContentLoaded', run);
  window.addEventListener('load', run);
  window.addEventListener('pagehide', snapshotAllAxureVars);
  window.addEventListener('beforeunload', snapshotAllAxureVars);
  document.addEventListener('click', () => setTimeout(snapshotAllAxureVars, 50), true);
})();