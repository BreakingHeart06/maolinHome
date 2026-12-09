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

// 3. 全站登录态强同步 + 救助/领养计数与个人中心跳转恢复
(function syncAxureFullState() {
  const user = localStorage.getItem('maolin_current_user'); // 真实手机号
  const nick = localStorage.getItem('maolin_current_nick'); // 真实昵称
  if (!user || !nick) return;

  // 当前账号的救助数、领养数本地增量记录
  const rescueKey = `maolin_rescue_add_${user}`;
  const adoptKey = `maolin_adopt_add_${user}`;
  const addRescue = parseInt(localStorage.getItem(rescueKey) || '0', 10);
  const addAdopt = parseInt(localStorage.getItem(adoptKey) || '0', 10);

  // 生成携带完整 Axure 全局变量的跳转链接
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

  // 把登录态写入 Axure 变量（仅更新登录相关变量，不动业务筛选变量）
  function syncVars() {
    try {
      if (window.$axure && typeof $axure.setGlobalVariable === 'function') {
        $axure.setGlobalVariable('your_name', nick);
        $axure.setGlobalVariable('phone', user);
        $axure.setGlobalVariable('OnLoadVariable', '1');
        // 检查 RP 里常见的登录状态标记变量（如果原本存在且为空，则设为 1）
        if ($axure.globalVariableProvider && $axure.globalVariableProvider.getVariableValues) {
          const vars = $axure.globalVariableProvider.getVariableValues() || {};
          Object.keys(vars).forEach(k => {
            if (/^(login|denglu|dl|islogin|state|status|flag)$/i.test(k) && (!vars[k] || vars[k] === '0')) {
              $axure.setGlobalVariable(k, '1');
            }
          });
        }
      }
    } catch (e) {}
  }

  // 劫持 Axure 内部页面跳转方法：一旦登录态存在，阻止任何自动踢向“登录.html”的跳转
  function hookAxureNavigate() {
    try {
      if (window.$axure && $axure.navigate && !window.$axure._maolinHooked) {
        const origNav = $axure.navigate;
        $axure.navigate = function(options) {
          const url = typeof options === 'string' ? options : (options && options.url);
          if (url && decodeURIComponent(url).includes('登录.html')) {
            console.log('已处于云端登录态，拦截多余的登录跳转');
            return;
          }
          return origNav.apply(this, arguments);
        };
        window.$axure._maolinHooked = true;
      }
    } catch (e) {}
  }

  function patchPageDOM() {
    syncVars();
    hookAxureNavigate();

    // 1) 修正个人中心里的默认占位手机号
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

    // 2) 导航栏“个人中心”显示当前昵称
    document.querySelectorAll('span').forEach(sp => {
      if (sp.innerText.trim() === '个人中心') {
        sp.innerText = `个人中心 (${nick})`;
      }
    });

    // 3) 个人中心页面：自动把新增的救助数 / 领养数累加到展示数字上
    if (decodeURIComponent(window.location.href).includes('个人中心.html') && !window._maolinCountApplied) {
      const allLabels = Array.from(document.querySelectorAll('.ax_default'));
      const rescueLabel = allLabels.find(el => el.innerText.trim().includes('救助') && el.innerText.trim().length <= 6);
      const adoptLabel = allLabels.find(el => el.innerText.trim().includes('领养') && el.innerText.trim().length <= 6);

      if (rescueLabel && addRescue > 0) {
        const rRect = rescueLabel.getBoundingClientRect();
        allLabels.forEach(numEl => {
          const numTxt = numEl.innerText.trim();
          if (/^\d+$/.test(numTxt)) {
            const nRect = numEl.getBoundingClientRect();
            if (Math.abs(nRect.left - rRect.left) < 80 && Math.abs(nRect.top - rRect.top) < 90) {
              const span = numEl.querySelector('span');
              if (span) span.innerText = String(parseInt(numTxt, 10) + addRescue);
            }
          }
        });
      }

      if (adoptLabel && addAdopt > 0) {
        const aRect = adoptLabel.getBoundingClientRect();
        allLabels.forEach(numEl => {
          const numTxt = numEl.innerText.trim();
          if (/^\d+$/.test(numTxt)) {
            const nRect = numEl.getBoundingClientRect();
            if (Math.abs(nRect.left - aRect.left) < 80 && Math.abs(nRect.top - aRect.top) < 90) {
              const span = numEl.querySelector('span');
              if (span) span.innerText = String(parseInt(numTxt, 10) + addAdopt);
            }
          }
        });
      }
      if (rescueLabel || adoptLabel) window._maolinCountApplied = true;
    }
  }

  patchPageDOM();
  window.addEventListener('DOMContentLoaded', patchPageDOM);
  window.addEventListener('load', patchPageDOM);
  let ticks = 0;
  const timer = setInterval(() => {
    patchPageDOM();
    if (++ticks >= 12) clearInterval(timer);
  }, 200);

  // 4) 全局点击拦截：
  // - 顶部导航（首页、找TA领养、申请领养、宠物档案、救助发布、个人中心）全部带登录态直接跳
  // - 救助发布提交后 -> 救助数 +1 并跳转个人中心
  // - 申请领养提交后 -> 领养数 +1 并跳转个人中心
  const navMap = {
    '首页': 'index.html',
    '找TA领养': '找TA领养.html',
    '申请领养': '申请领养.html',
    '宠物档案': '宠物档案.html',
    '救助发布': '救助发布.html'
  };

  ['mousedown', 'mouseup', 'click'].forEach(evtName => {
    document.addEventListener(evtName, function(e) {
      const box = e.target.closest('.ax_default');
      if (!box) return;
      const txt = box.innerText.trim();

      // A. 导航栏直达，彻底绕过主页里的“未登录弹窗”
      if (navMap[txt]) {
        e.stopImmediatePropagation();
        if (evtName === 'click') {
          window.location.href = buildAxureUrl(navMap[txt]);
        }
        return;
      }

      if (txt.startsWith('个人中心')) {
        e.stopImmediatePropagation();
        if (evtName === 'click') {
          window.location.href = buildAxureUrl('个人中心.html');
        }
        return;
      }

      // B. 详情页里的“申请领养”按钮 -> 带登录态跳入申请领养页
      if (txt === '申请领养' && !decodeURIComponent(window.location.href).includes('申请领养.html')) {
        e.stopImmediatePropagation();
        if (evtName === 'click') {
          window.location.href = buildAxureUrl('申请领养.html');
        }
        return;
      }

      // C. 救助发布页点击“发布信息” -> 写入后救助数 +1 并跳转个人中心
      if (txt === '发布信息' && decodeURIComponent(window.location.href).includes('救助发布.html')) {
        if (evtName === 'click') {
          localStorage.setItem(rescueKey, String(addRescue + 1));
          setTimeout(() => {
            window.location.href = buildAxureUrl('个人中心.html');
          }, 500);
        }
        return;
      }

      // D. 申请领养页点击“提交申请” -> 写入后领养数 +1 并跳转个人中心
      if ((txt === '提交申请' || txt === '确认提交') && decodeURIComponent(window.location.href).includes('申请领养.html')) {
        if (evtName === 'click') {
          localStorage.setItem(adoptKey, String(addAdopt + 1));
          setTimeout(() => {
            window.location.href = buildAxureUrl('个人中心.html');
          }, 500);
        }
        return;
      }

      // E. 查看动物档案按钮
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