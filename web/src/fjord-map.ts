import { bounds, groundAt, sea, sites } from './fjord-ground';
import type { FreeFlight } from './free-flight';
export function makeChart(canvas: HTMLCanvasElement) {
  const size = canvas.width,
    span = 300,
    x0 = -150,
    z0 = -190;
  const px = (x: number) => ((x - x0) / span) * size,
    pz = (z: number) => ((z - z0) / span) * size;
  const layer = document.createElement('canvas');
  layer.width = layer.height = size;
  const base = layer.getContext('2d')!,
    pixels = base.createImageData(size, size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = x0 + (i * span) / size,
        z = z0 + (j * span) / size,
        h = groundAt(x, z);
      const relief = Math.max(-20, Math.min(20, (groundAt(x + 1, z) - h) * 12));
      let rgb = [72, 115, 125];
      if (h >= sea)
        rgb = [
          142 + h * 0.72 + relief,
          158 + h * 0.5 + relief,
          122 + h * 0.83 + relief,
        ];
      if (
        h > 4 &&
        Math.floor(h / 8) !== Math.floor(groundAt(x + 0.75, z + 0.75) / 8)
      )
        rgb = rgb.map((v) => v * 0.8);
      pixels.data.set([...rgb, 255], (j * size + i) * 4);
    }
  base.putImageData(pixels, 0, 0);
  base.strokeStyle = '#f8eed591';
  base.setLineDash([3, 5]);
  base.strokeRect(
    px(bounds.west),
    pz(bounds.north),
    px(bounds.east) - px(bounds.west),
    pz(bounds.south) - pz(bounds.north),
  );
  base.setLineDash([]);
  base.strokeStyle = '#e7d2ab';
  base.lineWidth = 2;
  base.beginPath();
  base.moveTo(px(-29), pz(-96));
  base.lineTo(px(29), pz(-96));
  base.stroke();
  const c = canvas.getContext('2d')!;
  return (flight: FreeFlight, selected: number) => {
    c.drawImage(layer, 0, 0);
    sites.forEach((s, i) => {
      const x = px(s.x),
        y = pz(s.z);
      c.fillStyle = flight.visited.has(i) ? '#d5edbf' : '#f8eaca';
      c.strokeStyle = '#263f36';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, 3.8, 0, 2 * Math.PI);
      c.fill();
      c.stroke();
      if (i === selected) {
        c.strokeStyle = '#ffd28c';
        c.lineWidth = 2.3;
        c.beginPath();
        c.arc(x, y, 8, 0, 2 * Math.PI);
        c.stroke();
      }
    });
    c.save();
    c.translate(px(flight.position.x), pz(flight.position.z));
    c.rotate(flight.heading);
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(5.5, 6);
    c.lineTo(0, 3.5);
    c.lineTo(-5.5, 6);
    c.closePath();
    c.fillStyle = '#ff9854';
    c.fill();
    c.strokeStyle = '#213831';
    c.lineWidth = 1.6;
    c.stroke();
    c.restore();
  };
}
