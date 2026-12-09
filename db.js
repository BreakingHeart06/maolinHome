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

// 3. 精准同步用户登录态（完整保留 Axure 原有所有业务全局变量，不覆盖无关变量）
(function syncAxureLoginState() {
  const user = localStorage.getItem('maolin_current_user'); // 真实手机号
  const nick = localStorage.getItem('maolin_current_nick'); // 真实昵称
  if (!user || !nick) return;

  // 辅助函数：把当前页面的全部 Axure 全局变量连同登录态一起带到下一个页面
  function buildAxureUrl(targetPage) {
    const params = new URLSearchParams();
    try {
      if (window.$axure && $axure.globalVariableProvider && $axure.globalVariableProvider.getVariableValues) {
        const currentVars = $axure.globalVariableProvider.getVariableValues() || {};
        Object.keys(currentVars).forEach(k => {
          if (currentVars[k] !== undefined && currentVars[k] !== '') {
            params.set(k, currentVars[k]);
          }
        });
      }
    } catch (e) {}
    params.set('your_name', nick);
    params.set('phone', user);
    params.set('CSUM', '1');
    return targetPage + '#' + params.toString();
  }

  function patchUserDisplay() {
    // 仅更新用户昵称和手机号变量，不动其他任何全局变量
    try {
      if (window.$axure && typeof $axure.setGlobalVariable === 'function') {
        $axure.setGlobalVariable('your_name', nick);
        $axure.setGlobalVariable('phone', user);
      }
    } catch (e) {}

    // 修正个人中心里的占位手机号（21323123213213）为当前真实手机号
    document.querySelectorAll('span, p, div').forEach(el => {
      if (el.children.length === 0 && el.innerText.trim() === '21323123213213') {
        el.innerText = user;
      }
    });
    document.querySelectorAll('input').forEach(inp => {
      const val = (inp.value || '').trim();
      const label = inp.parentElement ? inp.parentElement.getAttribute('data-label') : '';
      if (val === '21323123213213' || label === 'phone' || label === '号码') {
        inp.value = user;
      } else if ((label === 'you name' || label === 'name' || label === '昵称') && !val) {
        inp.value = nick;
      }
    });

    // 导航栏“个人中心”显示当前昵称
    document.querySelectorAll('span').forEach(sp => {
      if (sp.innerText.trim() === '个人中心') {
        sp.innerText = `个人中心 (${nick})`;
      }
    });
  }

  patchUserDisplay();
  window.addEventListener('DOMContentLoaded', patchUserDisplay);
  window.addEventListener('load', patchUserDisplay);
  // 仅在前 1.5 秒内刷新几次 DOM 显示，防止 Axure OnPageLoad 把占位手机号刷回来
  let n = 0;
  const t = setInterval(() => {
    patchUserDisplay();
    if (++n >= 8) clearInterval(t);
  }, 200);

  // 已登录状态下，点击“个人中心”或“查看档案”时携带全部 Axure 全局变量正常跳转
  ['mousedown', 'mouseup', 'click'].forEach(evtName => {
    document.addEventListener(evtName, function(e) {
      const box = e.target.closest('.ax_default');
      if (!box) return;
      const txt = box.innerText.trim();

      if (txt.startsWith('个人中心')) {
        e.stopImmediatePropagation();
        if (evtName === 'click') {
          window.location.href = buildAxureUrl('个人中心.html');
        }
        return;
      }

      if (txt === '查看档案') {
        e.stopImmediatePropagation();
        if (evtName !== 'click') return;
        const btnRect = box.getBoundingClientRect();
        let petName = '';
        let minDist = 9999;
        document.querySelectorAll('.ax_default span').forEach(sp => {
          const name = sp.innerText.trim();
          if (!name || ['查看档案', '疫苗完成', '已绝育', '待领养', '我要领养', '首页', '找TA领养', '申请领养', '宠物档案', '救助发布'].includes(name)) return;
          if (name.startsWith('个人中心') || name.includes('毛邻家园')) return;
          const r = sp.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return;
          const dx = btnRect.left - r.left;
          const dy = Math.abs(btnRect.top - r.top);
          if (dx > -50 && dx < 350 && dy < 120) {
            const dist = Math.hypot(dx, dy);
            if (dist < minDist) {
              minDist = dist;
              petName = name;
            }
          }
        });
        if (petName) {
          window.location.href = buildAxureUrl(encodeURIComponent(petName) + '.html');
        }
      }
    }, true);
  });
})();