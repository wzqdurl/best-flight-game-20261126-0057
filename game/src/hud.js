// Ridge Runner — the instrument panel: airspeed, altitude, heading tape,
// throttle and fuel, the artificial horizon, and the mission readout.
// The gauges are lit DOM, updated every frame from the flight state.
import { headingDegrees, altitudeAGL } from './plane.js';
import { CONFIG } from './config.js';

const MS_TO_KT = 1.94384;
const M_TO_FT = 3.28084;

function el(id) {
  return document.getElementById(id);
}

function compassLabel(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(deg / 45) % 8];
}

export function createHud() {
  const horizon = el('horizon').getContext('2d');

  function drawHorizon(bank, pitch) {
    const w = 148;
    const h = 148;
    const ctx = horizon;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 70, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-bank);
    const pitchPx = Math.max(-60, Math.min(60, (pitch * 180) / Math.PI)) * 1.6;
    // Sky and ground halves.
    ctx.fillStyle = '#2f6fb8';
    ctx.fillRect(-90, -90 + pitchPx, 180, 90);
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(-90, pitchPx, 180, 90);
    ctx.strokeStyle = '#f2f2e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-90, pitchPx);
    ctx.lineTo(90, pitchPx);
    ctx.stroke();
    ctx.restore();
    // Fixed aircraft symbol.
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 26, h / 2);
    ctx.lineTo(w / 2 - 8, h / 2);
    ctx.moveTo(w / 2 + 8, h / 2);
    ctx.lineTo(w / 2 + 26, h / 2);
    ctx.moveTo(w / 2, h / 2 - 4);
    ctx.lineTo(w / 2, h / 2 + 4);
    ctx.stroke();
    // Rim.
    ctx.strokeStyle = '#e8e8dc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 70, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawCompass(heading) {
    const tape = el('compass-tape');
    let html = '';
    for (let d = -60; d <= 60; d += 15) {
      const deg = ((Math.round(heading) + d) % 360 + 360) % 360;
      const label = deg % 45 === 0 ? compassLabel(deg) : String(deg).padStart(3, '0');
      const off = (d / 60) * 50;
      html += `<span style="left:${50 + off}%">${label}</span>`;
    }
    tape.innerHTML = html;
  }

  return {
    update(plane, mission, score, timeLeft) {
      const kt = Math.round(plane.speed * MS_TO_KT);
      const agl = Math.round(altitudeAGL(plane) * M_TO_FT);
      const msl = Math.round(plane.position.y * M_TO_FT);
      const heading = headingDegrees(plane);
      const vsi = Math.round(plane.verticalSpeed * M_TO_FT * 60);

      el('hud-ias').textContent = String(kt);
      el('hud-alt').textContent = `${agl}`;
      el('hud-alt-msl').textContent = `${msl} MSL`;
      el('hud-vsi').textContent = `${vsi >= 0 ? '+' : ''}${vsi}`;
      el('hud-hdg').textContent = `${String(Math.round(heading)).padStart(3, '0')}° ${compassLabel(heading)}`;
      drawCompass(heading);
      el('hud-thr').style.width = `${Math.round(plane.throttle * 100)}%`;
      el('hud-thr-num').textContent = `${Math.round(plane.throttle * 100)}%`;
      const fuelPct = Math.round((plane.fuel / CONFIG.fuelCapacity) * 100);
      el('hud-fuel').style.width = `${fuelPct}%`;
      el('hud-fuel-num').textContent = `${fuelPct}%`;
      el('hud-fuel').classList.toggle('low', fuelPct < 25);
      el('hud-score').textContent = String(score);
      el('hud-time').textContent = timeLeft === null ? '--:--' : formatTime(timeLeft);
      el('hud-mission').textContent = mission ? mission.objectiveText() : '';
      el('hud-progress').textContent = mission ? mission.progressText() : '';

      const warn = el('hud-warn');
      const warnings = [];
      if (plane.stallWarning) warnings.push('STALL');
      if (fuelPct < 25 && fuelPct > 0) warnings.push('LOW FUEL');
      if (plane.fuel <= 0) warnings.push('FUEL EMPTY');
      if (agl < 150 && plane.speed > 10 && !plane.onGround) warnings.push('TERRAIN');
      warn.textContent = warnings.join('  •  ');
      warn.style.visibility = warnings.length ? 'visible' : 'hidden';

      drawHorizon(plane.bank, plane.pitch);
    },
  };
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
