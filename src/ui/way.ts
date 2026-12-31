import type * as THREE from 'three';
import { CLOUDS, REGIONS, wrap, type Region, type Theme } from '../world/wild/regions';
import { save, store, truth } from '../play/save';

/** Bao xa thì tới bờ của miền `r`; Thiên Cung thì tính cả độ cao còn phải lên. */
export const reachOf = (r: Region, p: THREE.Vector3) => { const d = Math.max(0, Math.hypot(wrap(r.x - p.x), wrap(r.z - p.z)) - r.R); return r.id === 'thien' ? Math.hypot(d, Math.max(0, CLOUDS - 60 - p.y)) : d; };
/** Quãng đường đọc cho gọn: dưới một cây số thì ghi mét, làm tròn tới chục. */
export const far = (d: number) => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);

/** Dẫn đường ra bốn bể. Chưa chọn gì thì chỉ tới miền gần nhất chưa đặt chân, ưu tiên nơi hợp cảnh giới, không còn nơi nào hợp thì nơi dễ nhất; tới hết rồi thì thôi. */
export const way = {
  /** Miền đang được chỉ tới. */
  goal(p: THREE.Vector3): Region | null {
    if (save.aim === 'khong') return null; const by = REGIONS.find(r => r.id === save.aim); if (by) return by;
    const left = REGIONS.filter(r => !save.gone.includes(r.id)), fit = left.filter(r => r.level !== null && r.level <= truth()), hard = (r: Region) => (fit.length ? 0 : r.level ?? 9), from = fit.length ? fit : left; return from.length ? from.reduce((a, b) => ((hard(b) - hard(a) || reachOf(b, p) - reachOf(a, p)) < 0 ? b : a)) : null;
  },
  /** Chọn nơi muốn tới trên bản đồ; chọn lại đúng nơi đang chỉ thì tắt mốc. */
  pick(id: Theme, p: THREE.Vector3) { save.aim = this.goal(p)?.id === id ? 'khong' : id; store(); },
  /** Vừa đặt chân tới. */
  reach(id: Theme) { if (save.gone.includes(id) && save.aim !== id) return; if (!save.gone.includes(id)) save.gone.push(id); if (save.aim === id) save.aim = ''; store(); },
};
