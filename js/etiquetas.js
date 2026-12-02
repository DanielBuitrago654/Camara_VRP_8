// Etiquetas dibujadas en canvas: globos numerados (como en el plano),
// rótulos de texto y la ficha flotante que se ve dentro de VR / AR.

import * as THREE from 'three';

const FUENTE = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

// Filas que se muestran en la ficha (solo las que tengan valor)
export function filasDe(d) {
  return [
    ['Diámetro', d.diametro],
    ['Dimensiones', d.dimensiones],
    ['Material', d.material],
    ['Conexión', d.conexion],
    ['Norma', d.norma],
    ['Cantidad por cámara', d.cantidad],
  ].filter(([, v]) => v !== undefined && v !== null && v !== '');
}

function texturaDe(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function crearGlobo(numero) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff';
  x.beginPath();
  x.arc(64, 64, 56, 0, Math.PI * 2);
  x.fill();
  x.lineWidth = 8;
  x.strokeStyle = '#14223a';
  x.stroke();
  x.fillStyle = '#14223a';
  x.font = `700 70px ${FUENTE}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(String(numero), 64, 69);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texturaDe(c), depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
  }));
  s.scale.set(0.11, 0.11, 1);
  s.renderOrder = 10;
  return s;
}

export function crearRotulo(texto, color = '#0077b6') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const x = c.getContext('2d');
  x.font = `700 44px ${FUENTE}`;
  x.fillStyle = color;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(texto, 256, 50);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaDe(c), transparent: true, toneMapped: false, depthWrite: false }));
  s.scale.set(0.9, 0.169, 1);
  return s;
}

function rectRedondeado(x, px, py, w, h, r) {
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
}

// Divide un texto en líneas que quepan en 'ancho'
function lineas(x, texto, ancho, max) {
  const palabras = String(texto).split(/\s+/);
  const out = [];
  let actual = '';
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (x.measureText(prueba).width > ancho && actual) {
      out.push(actual);
      actual = p;
    } else {
      actual = prueba;
    }
  }
  if (actual) out.push(actual);
  if (out.length > max) {
    out.length = max;
    out[max - 1] = out[max - 1].replace(/\s*\S*$/, '…');
  }
  return out;
}

// Ficha 3D: un plano con textura de canvas. Ancho en metros = 0.64
export function crearFicha3D() {
  const W = 1024, H = 640;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const tex = texturaDe(c);
  const malla = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.64 * H / W),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
  );
  malla.renderOrder = 20;
  malla.visible = false;

  function actualizar(d, instancia) {
    x.clearRect(0, 0, W, H);
    rectRedondeado(x, 6, 6, W - 12, H - 12, 34);
    x.fillStyle = 'rgba(11, 22, 40, 0.93)';
    x.fill();
    x.lineWidth = 6;
    x.strokeStyle = '#ff9f1c';
    x.stroke();

    // Número
    x.fillStyle = '#ff9f1c';
    x.beginPath();
    x.arc(88, 92, 48, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#0b1628';
    x.font = `700 54px ${FUENTE}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(d.numero ? String(d.numero) : '•', 88, 95);

    // Título
    x.textAlign = 'left';
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#ffffff';
    x.font = `700 44px ${FUENTE}`;
    let y = 80;
    const tit = lineas(x, d.nombre, W - 210, 2);
    for (const l of tit) { x.fillText(l, 160, y); y += 52; }
    if (instancia) {
      x.font = `400 28px ${FUENTE}`;
      x.fillStyle = '#9fb3cc';
      x.fillText(instancia, 160, y - 6);
      y += 34;
    }
    y = Math.max(y, 170) + 18;

    // Datos
    for (const [k, v] of filasDe(d)) {
      x.font = `400 30px ${FUENTE}`;
      x.fillStyle = '#9fb3cc';
      x.fillText(k, 52, y);
      x.font = `600 34px ${FUENTE}`;
      x.fillStyle = '#ffffff';
      const val = lineas(x, v, W - 400, 1)[0];
      x.fillText(val, 360, y);
      y += 50;
    }

    // Descripción
    if (d.descripcion && y < H - 60) {
      y += 10;
      x.font = `400 28px ${FUENTE}`;
      x.fillStyle = '#d7e1ee';
      const max = Math.max(1, Math.floor((H - 30 - y) / 36));
      for (const l of lineas(x, d.descripcion, W - 104, max)) { x.fillText(l, 52, y); y += 36; }
    }
    tex.needsUpdate = true;
  }

  return { malla, actualizar };
}
