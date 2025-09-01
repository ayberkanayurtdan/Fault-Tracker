const API = "http://localhost:5174/api";

// Elements
const views = { login: document.getElementById("login"), admin: document.getElementById("admin"), tech: document.getElementById("tech") };
const logoutBtn = document.getElementById("logoutBtn");
const navAdmin = document.getElementById("navAdmin");
const navTech = document.getElementById("navTech");

function show(view){
  Object.values(views).forEach(v=>v.classList.add("hidden"));
  views[view].classList.remove("hidden");
  const s = sessionStorage.getItem("fts_session");
  logoutBtn.classList.toggle("hidden", !s);
  navAdmin.classList.toggle("hidden", !(s && JSON.parse(s).role==="admin"));
  navTech.classList.toggle("hidden", !(s && JSON.parse(s).role==="technician"));
}

logoutBtn.addEventListener("click", ()=>{ sessionStorage.removeItem("fts_session"); show("login"); });

navAdmin.addEventListener("click", ()=> show("admin"));
navTech.addEventListener("click", ()=> show("tech"));

// Helper: API call
async function api(path, opt={}){
  const res = await fetch(API + path, { headers: { "Content-Type":"application/json" }, ...(opt.method ? {method:opt.method} : {}), body: opt.body ? JSON.stringify(opt.body) : undefined });
  if (!res.ok) {
    const txt = await res.text(); throw new Error(txt || "API error");
  }
  return res.json();
}

// LOGIN
document.getElementById("loginBtn").addEventListener("click", async ()=>{
  const u = document.getElementById("loginUser").value.trim();
  const p = document.getElementById("loginPass").value;
  try {
    const r = await api("/login", { method:"POST", body:{ username:u, password:p } });
    sessionStorage.setItem("fts_session", JSON.stringify(r));
    if (r.role === "admin") { loadTechs(); show("admin"); }
    else { loadTickets(); show("tech"); }
  } catch(err){ document.getElementById("loginError").textContent = "Giriş hatası"; document.getElementById("loginError").classList.remove("hidden"); }
});

// ADMIN: technicians
async function loadTechs(){
  const rows = await api("/technicians");
  const tbody = document.getElementById("techList"); tbody.innerHTML = "";
  document.getElementById("noTech").classList.toggle("hidden", rows.length>0);
  rows.forEach(r=>{
    const tr = document.createElement("tr"); const td1 = document.createElement("td"); td1.textContent = r.username;
    const td2 = document.createElement("td"); td2.className = "right";
    const del = document.createElement("button"); del.className="btn danger"; del.textContent="Sil";
    del.addEventListener("click", async ()=>{
      if (!confirm("Silmek istediğinize emin misiniz?")) return;
      await api("/technicians/"+r.id, { method:"DELETE" });
      loadTechs();
    });
    td2.appendChild(del); tr.appendChild(td1); tr.appendChild(td2); tbody.appendChild(tr);
  });
}

document.getElementById("addTechBtn").addEventListener("click", async ()=>{
  const u = document.getElementById("techUser").value.trim();
  const p = document.getElementById("techPass").value;
  if (!u || !p) return alert("Gerekli alanlar");
  await api("/technicians", { method:"POST", body:{ username:u, password:p } });
  document.getElementById("techUser").value=""; document.getElementById("techPass").value="";
  loadTechs();
});

// TECH: tickets
async function loadTickets(){
  const open = await api("/faults?status=open");
  const resolved = await api("/faults?status=resolved");
  const openList = document.getElementById("openList"); const resolvedList = document.getElementById("resolvedList");
  openList.innerHTML = ""; resolvedList.innerHTML = "";
  document.getElementById("noOpen").classList.toggle("hidden", open.length>0);
  document.getElementById("noResolved").classList.toggle("hidden", resolved.length>0);

  function createTicketNode(t, canEdit){
    const div = document.createElement("div"); div.className="ticket card";
    if (t.photoUrl) {
      const img = document.createElement("img");
      img.src = t.photoUrl.startsWith("/uploads") ? "http://localhost:5174" + t.photoUrl : t.photoUrl;
      //img.src = t.photoUrl.startsWith("/uploads") ? location.origin + t.photoUrl : t.photoUrl;
      img.style.width = "120px";
      img.style.height = "100px";
      img.style.objectFit = "cover";
      div.appendChild(img);
    }
    const meta = document.createElement("div"); meta.style.marginLeft="8px";
    const title = document.createElement("div"); title.textContent = t.title; title.style.fontWeight="600";
    const desc = document.createElement("div"); desc.textContent = t.description || ""; desc.className="muted";
    meta.appendChild(title); meta.appendChild(desc);

    // updates
    const ulist = document.createElement("ul"); ulist.style.paddingLeft="16px";
    (async ()=>{
      const ups = await api("/faults/"+t.id+"/updates");
      if (ups.length===0) { const li=document.createElement("li"); li.className="muted"; li.textContent="Güncelleme yok"; ulist.appendChild(li); }
      else ups.forEach(u=>{ const li=document.createElement("li"); li.textContent = u.message + " ("+ new Date(u.createdAt).toLocaleString()+")"; ulist.appendChild(li); });
    })();
    meta.appendChild(ulist);

    if (canEdit){
      const row = document.createElement("div"); row.style.display="flex"; row.style.gap="8px"; row.style.marginTop="8px";
      const input = document.createElement("input"); input.placeholder="Güncelleme ekle..."; input.style.flex="1";
      const addBtn = document.createElement("button"); addBtn.className="btn"; addBtn.textContent="Ekle";
      addBtn.addEventListener("click", async ()=>{
        if (!input.value.trim()) return;
        await api("/faults/"+t.id+"/updates", { method:"POST", body:{ message: input.value.trim() } });
        loadTickets();
      });
      const solveBtn = document.createElement("button"); solveBtn.className="btn primary"; solveBtn.textContent="Arıza Çözüldü";
      solveBtn.addEventListener("click", async ()=>{
        if (!confirm("Arızayı çözüldü olarak işaretlemek istediğinize emin misiniz?")) return;
        await api("/faults/"+t.id+"/resolve", { method:"POST" });
        loadTickets();
      });
      row.appendChild(input); row.appendChild(addBtn); row.appendChild(solveBtn);
      meta.appendChild(row);
    }
    div.appendChild(meta);
    return div;
  }

  open.forEach(t=> openList.appendChild(createTicketNode(t, true)));
  resolved.forEach(t=> resolvedList.appendChild(createTicketNode(t, false)));
}

document.getElementById("addTicketBtn").addEventListener("click", async ()=>{
  const name = document.getElementById("ticketName").value.trim();
  const desc = document.getElementById("ticketDesc").value.trim();
  const file = document.getElementById("ticketPhoto").files[0];
  let photoUrl = null;
  if (file) {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch((API + "/upload"), { method:"POST", body: form });
    const j = await res.json(); photoUrl = j.url;
  }
  await api("/faults", { method:"POST", body:{ title: name, description: desc, photoUrl } });
  document.getElementById("ticketName").value=""; document.getElementById("ticketDesc").value=""; document.getElementById("ticketPhoto").value="";
  loadTickets();
});

// boot
(function(){
  const s = sessionStorage.getItem("fts_session");
  if (s) {
    const r = JSON.parse(s);
    if (r.role === "admin") { show("admin"); loadTechs(); }
    else { show("tech"); loadTickets(); }
  } else show("login");
})();
