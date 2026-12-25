const map = document.querySelector("#map");
const layer = document.querySelector("#objects-layer");
const objectList = document.querySelector("#object-list");
const objectName = document.querySelector("#object-name");
const roomName = document.querySelector("#room-name");
const importFile = document.querySelector("#import-file");
const announcement = document.querySelector("#announcement");
const roomInput = document.querySelector("#room-name");
const STORAGE_PREFIX = "spatial-sync-room:";
const COLORS = ["#80e0ba", "#83b8f4", "#f0c879", "#d69df0", "#f0958c"];
let room = "studio";
let objects = [];
let channel;
let deferredInstallPrompt;
let draggingId = null;
let dragMoved = false;
let nextObjectName = "";

function validObjects(value) {
  return Array.isArray(value) && value.length <= 500 && value.every((item) =>
    item &&
    typeof item.id === "string" &&
    item.id.length > 0 &&
    typeof item.name === "string" &&
    item.name.trim().length > 0 &&
    item.name.length <= 50 &&
    Number.isFinite(item.x) && item.x >= 0 && item.x <= 100 &&
    Number.isFinite(item.y) && item.y >= 0 && item.y <= 100
  );
}

function announce(message) {
  announcement.textContent = message;
}

function roomStorageKey(name) {
  return `${STORAGE_PREFIX}${name}`;
}

function saveRoom() {
  try {
    localStorage.setItem(roomStorageKey(room), JSON.stringify(objects));
  } catch (error) {
    announce("Could not save this room. Check available browser storage.");
    return false;
  }
  if (channel) channel.postMessage({ objects });
  return true;
}

function setRoom(nextRoom) {
  const normalized = nextRoom.trim().replace(/\s+/g, "-").slice(0, 40).toLowerCase() || "studio";
  room = normalized;
  roomInput.value = normalized;
  if (channel) channel.close();
  channel = "BroadcastChannel" in window ? new BroadcastChannel(`${STORAGE_PREFIX}${room}`) : null;
  if (channel) {
    channel.addEventListener("message", (event) => {
      if (!validObjects(event.data?.objects)) return;
      objects = event.data.objects;
      try {
        localStorage.setItem(roomStorageKey(room), JSON.stringify(objects));
      } catch {
        announce("Room updated in this tab, but could not save to browser storage.");
      }
      render();
    });
  }
  try {
    const stored = localStorage.getItem(roomStorageKey(room));
    objects = stored ? JSON.parse(stored) : [];
    if (!validObjects(objects)) objects = [];
  } catch {
    objects = [];
    announce("Could not read this room from browser storage.");
  }
  render();
  announce(`Opened room ${room}.`);
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

function render() {
  layer.replaceChildren();
  objectList.replaceChildren();
  document.querySelector("#object-count").textContent = `${objects.length} ${objects.length === 1 ? "object" : "objects"}`;
  document.querySelector("#sidebar-count").textContent = objects.length;
  document.querySelector("#empty-hint").hidden = objects.length > 0;
  map.classList.toggle("map-add-cursor", Boolean(nextObjectName));

  if (objects.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "Your room is ready. Add an object above, then place it on the map.";
    objectList.append(empty);
  }

  objects.forEach((item, index) => {
    const x = item.x * 10;
    const y = item.y * 6.2;
    const color = COLORS[index % COLORS.length];
    const node = svgElement("g", {
      class: "object-node",
      transform: `translate(${x} ${y})`,
      tabindex: "0",
      role: "button",
      "aria-label": `${item.name}, at ${Math.round(item.x)}, ${Math.round(item.y)}. Drag to move.`,
      "data-id": item.id,
    });
    node.append(
      svgElement("circle", { class: "node-halo", r: "17", fill: color }),
      svgElement("circle", { class: "node-core", r: "6", fill: color }),
    );
    const label = svgElement("text", { class: "node-label", x: "13", y: "4" });
    label.textContent = item.name;
    node.append(label);
    layer.append(node);

    const row = document.createElement("div");
    row.className = "object-item";
    const marker = document.createElement("span");
    marker.className = "object-marker";
    marker.style.borderColor = color;
    const name = document.createElement("span");
    name.className = "object-label";
    name.textContent = item.name;
    const position = document.createElement("span");
    position.className = "object-position";
    position.textContent = `${Math.round(item.x)}, ${Math.round(item.y)}`;
    const remove = document.createElement("button");
    remove.className = "remove-button";
    remove.type = "button";
    remove.setAttribute("aria-label", `Remove ${item.name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      objects = objects.filter((candidate) => candidate.id !== item.id);
      const saved = saveRoom();
      render();
      if (saved) announce(`${item.name} removed.`);
    });
    row.append(marker, name, position, remove);
    objectList.append(row);
  });
}

function mapPoint(event) {
  const point = map.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const coordinates = point.matrixTransform(map.getScreenCTM().inverse());
  return {
    x: Math.max(0, Math.min(100, coordinates.x / 10)),
    y: Math.max(0, Math.min(100, coordinates.y / 6.2)),
  };
}

function addObject(name, point) {
  const item = {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: name.trim().slice(0, 50),
    x: point?.x ?? 50,
    y: point?.y ?? 50,
  };
  objects.push(item);
  nextObjectName = "";
  objectName.value = "";
  const saved = saveRoom();
  render();
  if (saved) announce(`${item.name} added to ${room}.`);
}

document.querySelector("#add-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = objectName.value.trim();
  if (!name) {
    objectName.focus();
    return;
  }
  nextObjectName = name;
  map.classList.add("map-add-cursor");
  announce(`${name} ready. Click the map to place it.`);
});

map.addEventListener("pointerdown", (event) => {
  const node = event.target.closest("[data-id]");
  if (node) {
    draggingId = node.dataset.id;
    dragMoved = false;
    map.setPointerCapture(event.pointerId);
    event.preventDefault();
  } else if (nextObjectName) {
    addObject(nextObjectName, mapPoint(event));
  }
});

map.addEventListener("pointermove", (event) => {
  if (!draggingId) return;
  const point = mapPoint(event);
  const item = objects.find((candidate) => candidate.id === draggingId);
  if (!item) return;
  if (Math.abs(item.x - point.x) + Math.abs(item.y - point.y) > 0.15) dragMoved = true;
  item.x = point.x;
  item.y = point.y;
  const node = layer.querySelector(`[data-id="${CSS.escape(draggingId)}"]`);
  if (node) node.setAttribute("transform", `translate(${point.x * 10} ${point.y * 6.2})`);
});

function finishDrag() {
  if (!draggingId) return;
  if (dragMoved) {
    const saved = saveRoom();
    render();
    if (saved) announce("Object position updated.");
  }
  draggingId = null;
}
map.addEventListener("pointerup", finishDrag);
map.addEventListener("pointercancel", finishDrag);

map.addEventListener("keydown", (event) => {
  const node = event.target.closest("[data-id]");
  if (!node || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  const item = objects.find((candidate) => candidate.id === node.dataset.id);
  if (!item) return;
  const step = event.shiftKey ? 5 : 1;
  if (event.key === "ArrowUp") item.y = Math.max(0, item.y - step);
  if (event.key === "ArrowDown") item.y = Math.min(100, item.y + step);
  if (event.key === "ArrowLeft") item.x = Math.max(0, item.x - step);
  if (event.key === "ArrowRight") item.x = Math.min(100, item.x + step);
  const saved = saveRoom();
  render();
  layer.querySelector(`[data-id="${CSS.escape(item.id)}"]`)?.focus();
  if (saved) announce(`${item.name} moved to ${Math.round(item.x)}, ${Math.round(item.y)}.`);
});

roomInput.addEventListener("change", () => setRoom(roomInput.value));
roomInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    roomInput.blur();
    setRoom(roomInput.value);
  }
});

document.querySelector("#export-button").addEventListener("click", () => {
  const data = new Blob([JSON.stringify({ room, objects }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = `spatial-sync-${room}.json`;
  link.click();
  URL.revokeObjectURL(url);
  announce(`Exported room ${room}.`);
});

document.querySelector("#import-button").addEventListener("click", () => importFile.click());
importFile.addEventListener("change", async () => {
  const file = importFile.files?.[0];
  importFile.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!validObjects(data.objects)) throw new Error("The file does not contain a valid room.");
    objects = data.objects.map((item) => ({ ...item, id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}` }));
    const saved = saveRoom();
    render();
    if (saved) announce(`Imported ${objects.length} objects into ${room}.`);
  } catch (error) {
    announce(error instanceof SyntaxError ? "Import failed: the file is not valid JSON." : error.message);
  }
});

window.addEventListener("storage", (event) => {
  if (event.key !== roomStorageKey(room) || !event.newValue) return;
  try {
    const updated = JSON.parse(event.newValue);
    if (!validObjects(updated)) return;
    objects = updated;
    render();
    announce(`Room ${room} updated in another tab.`);
  } catch {
    announce("Could not read a room update from another tab.");
  }
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  document.querySelector("#install-button").hidden = false;
});
document.querySelector("#install-button").addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.querySelector("#install-button").hidden = true;
});
window.addEventListener("appinstalled", () => {
  document.querySelector("#install-button").hidden = true;
  announce("Spatial Sync installed.");
});

setRoom("studio");
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("./service-worker.js").catch(() => {
    announce("Offline caching could not be enabled in this browser.");
  });
}
