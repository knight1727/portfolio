// LoRa radio: time on air, range and battery life. 125 kHz channels, spreading factors 7 to 12.
export const SF = [7, 8, 9, 10, 11, 12], BAND = 125000;
export const SENSITIVITY = { 7: -123, 8: -126, 9: -129, 10: -132, 11: -134.5, 12: -137 }; // dBm, SX1276 data sheet
// Semtech formula: explicit header, CRC on, coding rate 4/5, 8 preamble symbols. bytes: whole radio payload.
export function airtime(sf, bytes) { const ts = 2 ** sf / BAND, slow = sf >= 11 ? 1 : 0, n = 8 + Math.max(0, Math.ceil((8 * bytes - 4 * sf + 28 + 16) / (4 * (sf - 2 * slow))) * 5); return (8 + 4.25 + n) * ts; }
// Mean path loss in dB for open farm land (log-distance model, exponent 3.1, 868 MHz, reference at 40 m).
export const pathLoss = (d) => 20 * Math.log10(868) + 20 * Math.log10(0.04) + 32.44 + 31 * Math.log10(Math.max(1, d) / 40) + 12;
// Battery life in years: 2 AA lithium cells, 14 dBm transmit, two receive windows. sleep also covers the sensor board and self-discharge.
export function battery(sf, bytes, perDay, { mAh = 2600, tx = 44, rx = 11.5, sleep = 0.02, wake = 5 } = {}) { const t = airtime(sf, bytes), listen = 2 * 8 * 2 ** sf / BAND, day = perDay * (tx * t + rx * listen + wake * 0.05) / 3600 + sleep * 24; return mAh * 0.85 / day / 365; }
