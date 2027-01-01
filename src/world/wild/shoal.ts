import * as THREE from 'three';

/** Số vùng đất gần nhất mà mặt biển biết đáy nông sâu, và cỡ ảnh của mỗi vùng. */
export const SLOT = 4, CN = 256;
/** Bản đồ đáy biển quanh mấy vùng đất gần nhất, cho mặt biển biết chỗ nào nông mà vỗ bọt. xy: tâm, z: nửa cạnh, w: có dùng không. */
export const SHOAL = { tex: { value: null as THREE.DataArrayTexture | null }, at: { value: Array.from({ length: SLOT }, () => new THREE.Vector4(0, 0, 1, 0)) } };

/** Miệng hố Hải Nhãn: tâm (x, z), bán kính, w: 1 là đã dựng đáy nên mặt biển khoét ra. */
export const HOLE = { value: new THREE.Vector4(0, 0, 1, 0) };
