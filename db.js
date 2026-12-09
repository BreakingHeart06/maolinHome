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

// 1. 注册新账号（手机号作为唯一登录账号，同时保存昵称）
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

// 2. 登录验证（用手机号 + 密码核对数据库）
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

// 3. 全站登录态同步：自动给 Axure 所有全局变量赋值 + 放行“查看档案”与“个人中心”
(function syncAxureLoginState() {
  const user = localStorage.getItem('maolin_current_user'); // 真实手机号
  const nick = localStorage.getItem('maolin_current_nick'); // 真实昵称
  if (!user || !nick) return;

  function applyVars() {
    try {
      if (window.$axure && typeof $axure.setGlobalVariable === 'function') {
        $axure.setGlobalVariable('your_name', nick);
        $axure.setGlobalVariable('phone', user);
        $axure.setGlobalVariable('OnLoadVariable', '1');
        $axure.setGlobalVariable('login', '1');
        // 遍历 Axure 内部所有全局变量，凡是空的或为 0 的状态变量统一激活
        if ($axure.globalVariableProvider && $axure.globalVariableProvider.getVariableValues) {
          const allVars = $axure.globalVariableProvider.getVariableValues();
          Object.keys(allVars || {}).forEach(k => {
            if (k.toLowerCase().includes('phone') || k.includes('号')) {
              $axure.setGlobalVariable(k, user);
            } else if (!allVars[k] || allVars[k] === '0' || allVars[k] === 'false') {
              $axure.setGlobalVariable(k, nick);
            }
          });
        }
      }
    } catch (e) {}
  }
  applyVars();

  window.addEventListener('load', function() {
    applyVars();

    // 1) 替换页面上的默认占位手机号和用户名文本框
    document.querySelectorAll('span, p, div').forEach(el => {
      if (el.children.length === 0 && el.innerText.trim() === '21323123213213') {
        el.innerText = user;
      }
    });

    document.querySelectorAll('input[type="text"], input[type="tel"]').forEach(inp => {
      const val = inp.value.trim();
      const label = inp.parentElement ? inp.parentElement.getAttribute('data-label') : '';
      if (val === '21323123213213' || label === 'phone' || label === '号码') {
        inp.value = user;
      } else if (label === 'you name' || label === 'name' || label === '昵称') {
        if (!val) inp.value = nick;
      }
    });

    // 2) 右上角“个人中心”显示当前昵称并直接跳转
    document.querySelectorAll('span').forEach(sp => {
      if (sp.innerText.trim() === '个人中心') {
        sp.innerText = `个人中心 (${nick})`;
        const box = sp.closest('.ax_default');
        if (box) {
          box.style.cursor = 'pointer';
          ['mousedown', 'mouseup', 'click'].forEach(evt => {
            box.addEventListener(evt, function(e) {
              e.stopImmediatePropagation();
              if (evt === 'click') {
                window.location.href = '个人中心.html#your_name=' + encodeURIComponent(nick) + '&CSUM=1';
              }
            }, true);
          });
        }
      }
    });

    // 3) 拦截“查看档案”按钮：已登录时直接跳往对应动物档案页，不弹“请先登录”
    document.querySelectorAll('span').forEach(sp => {
      if (sp.innerText.trim() === '查看档案') {
        const btnBox = sp.closest('.ax_default');
        if (!btnBox) return;
        btnBox.style.cursor = 'pointer';
        ['mousedown', 'mouseup', 'click'].forEach(evt => {
          btnBox.addEventListener(evt, function(e) {
            e.stopImmediatePropagation();
            if (evt !== 'click') return;
            // 自动寻找同一张卡片里的动物名字（如 小橘 / 可乐 / 麻薯 等）
            const btnRect = btnBox.getBoundingClientRect();
            let petName = '';
            document.querySelectorAll('span').forEach(other => {
              const txt = other.innerText.trim();
              if (!txt || txt === '查看档案' || txt === '疫苗完成' || txt === '已绝育' || txt === '待领养') return;
              const r = other.getBoundingClientRect();
              if (Math.abs(r.top - btnRect.top) < 60 && Math.abs(r.left - btnRect.left) < 260) {
                petName = txt;
              }
            });
            if (petName) {
              window.location.href = encodeURIComponent(petName) + '.html#your_name=' + encodeURIComponent(nick) + '&CSUM=1';
            }
          }, true);
        });
      }
    });
  });
})();