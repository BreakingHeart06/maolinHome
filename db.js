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
    if (res.ok) {
      console.log(`成功写入 ${tableName} 表:`, dataObj);
    } else {
      console.error('写入失败:', await res.text());
    }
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