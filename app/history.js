// 占卜记录：localStorage，最多 200 条，新的在前
const KEY = "tarot.history", MAX = 200;

export function list() {
  const arr = JSON.parse(localStorage.getItem(KEY) || "[]");
  if (!Array.isArray(arr)) throw new Error("占卜记录格式损坏，已保留原数据");
  return arr;
}

function write(arr) {
  // setItem 失败时保留旧值，交由界面提示用户处理配额或访问权限。
  localStorage.setItem(KEY, JSON.stringify(arr.slice(0, MAX)));
}

export function save(entry) {
  const arr = list().filter(e => e.id !== entry.id);
  arr.unshift({ ...entry, updated: Date.now() });
  write(arr);
}

export const get = id => list().find(e => e.id === id);
export const remove = id => write(list().filter(e => e.id !== id));
