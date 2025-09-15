const $ = sel => document.querySelector(sel);
const ioClient = io();
let myNick = "", isOp = false;

function addMsg(html, cls=""){
  const li = document.createElement("li");
  li.className = "msg " + cls;
  li.innerHTML = html;
  $("#msgs").appendChild(li);
  $("#msgs").scrollTop = $("#msgs").scrollHeight;
}

$("#enter").onclick = () => {
  const n = $("#nick").value.trim() || "ضيف";
  myNick = n;
  ioClient.emit("set-nick", n);
  const ad = $("#admin").value.trim();
  if(ad) ioClient.emit("chat", "/login " + ad);
  $("#login").classList.add("hidden");
  $("#chat").classList.remove("hidden");
};

$("#send").onclick = () => {
  const t = $("#text").value;
  if(!t) return;
  ioClient.emit("chat", t);
  $("#text").value = "";
};

$("#text").addEventListener("keydown", e => {
  if(e.key === "Enter") $("#send").click();
});

// فتح/إغلاق قائمة النكات
$("#roomname").onclick = () => $("#nicksheet").classList.remove("hidden");
$("#closeSheet").onclick = () => $("#nicksheet").classList.add("hidden");

ioClient.on("hello", ({room, nick, users}) => {
  addMsg(`🎉 أهلاً <span class="nick">${nick}</span> — دخلت ${room}`, "sys");
  $("#count").textContent = users.length;
  renderNicks(users);
});

ioClient.on("nicks", (list) => {
  $("#count").textContent = list.length;
  renderNicks(list);
});

ioClient.on("sys", (text) => addMsg(`💬 <span class="sys">${text}</span>`, "sys"));

ioClient.on("list", (arr) => {
  renderNicks(arr);
  $("#nicksheet").classList.remove("hidden");
});

ioClient.on("chat", ({nick, text, isOp}) => {
  const cls = isOp ? "op" : "";
  addMsg(`<span class="nick ${cls}">${nick}:</span> ${escapeHTML(text)}`);
});

function renderNicks(arr){
  const ul = $("#nicklist"); ul.innerHTML = "";
  arr.forEach(n => {
    const li = document.createElement("li");
    li.textContent = n;
    ul.appendChild(li);
  });
}

function escapeHTML(s){
  return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
