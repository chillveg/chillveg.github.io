/**
 * ============================================================
 * 純 ES5 離線 QR Code 產生器 (ISO/IEC 18004, Byte Mode, EC Level M)
 * 零外部依賴，唔需要連任何外部 API，兼容 iOS 6+ 至 iOS 18
 * 支援 Version 1 至 Version 10（最多約 213 位元組，足夠任何網址）
 * ============================================================
 */
(function (global) {
  'use strict';

  // GF(256) exp / log 表（primitive polynomial 0x11D）
  var EXP_TABLE = [];
  var LOG_TABLE = [];
  (function initGalois() {
    var i, x = 1;
    for (i = 0; i < 256; i++) {
      EXP_TABLE[i] = x;
      if (i < 255) {
        LOG_TABLE[x] = i;
      }
      x = x << 1;
      if (x & 0x100) {
        x ^= 0x11D;
      }
    }
    for (i = 256; i < 512; i++) {
      EXP_TABLE[i] = EXP_TABLE[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP_TABLE[LOG_TABLE[a] + LOG_TABLE[b]];
  }

  function polyMul(p1, p2) {
    var res = [];
    var i, j;
    for (i = 0; i < p1.length + p2.length - 1; i++) {
      res[i] = 0;
    }
    for (i = 0; i < p1.length; i++) {
      for (j = 0; j < p2.length; j++) {
        res[i + j] ^= gfMul(p1[i], p2[j]);
      }
    }
    return res;
  }

  function rsGeneratorPoly(ecCount) {
    var poly = [1];
    var i;
    for (i = 0; i < ecCount; i++) {
      poly = polyMul(poly, [1, EXP_TABLE[i]]);
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    var gen = rsGeneratorPoly(ecCount);
    var msg = data.slice(0);
    var i, j, factor;
    for (i = 0; i < ecCount; i++) {
      msg.push(0);
    }
    for (i = 0; i < data.length; i++) {
      factor = msg[i];
      if (factor !== 0) {
        for (j = 0; j < gen.length; j++) {
          msg[i + j] ^= gfMul(gen[j], factor);
        }
      }
    }
    return msg.slice(data.length);
  }

  // Version 1 - 10, Error Correction Level M 規格表
  // [totalCodewords, ecPerBlock, group1Blocks, group1DataCW, group2Blocks, group2DataCW]
  var VERSION_TABLE_M = [
    null,
    [26,  10, 1, 16, 0, 0],   // V1 (21x21)  max 14 bytes
    [44,  16, 1, 28, 0, 0],   // V2 (25x25)  max 26 bytes
    [70,  26, 1, 44, 0, 0],   // V3 (29x29)  max 42 bytes
    [100, 18, 2, 32, 0, 0],   // V4 (33x33)  max 62 bytes
    [134, 24, 2, 43, 0, 0],   // V5 (37x37)  max 84 bytes
    [172, 16, 4, 27, 0, 0],   // V6 (41x41)  max 106 bytes
    [196, 18, 4, 31, 0, 0],   // V7 (45x45)  max 122 bytes
    [242, 22, 2, 38, 2, 39],  // V8 (49x49)  max 152 bytes
    [292, 22, 3, 36, 2, 37],  // V9 (53x53)  max 180 bytes
    [346, 26, 4, 43, 1, 44]   // V10 (57x57) max 213 bytes
  ];

  // Alignment pattern center positions for Versions 1 - 10
  var ALIGNMENT_POS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50]
  ];

  // Version information bits for Versions 7 - 10 (18-bit BCH)
  var VERSION_BITS = {
    7:  0x07C94,
    8:  0x085BC,
    9:  0x09A99,
    10: 0x0A4D3
  };

  // Format information bits for EC Level M (00) + Mask 0..7 (already XOR'd with 0x5412)
  var FORMAT_BITS_M = [
    0x5412, // Mask 0
    0x5125, // Mask 1
    0x5E7C, // Mask 2
    0x5B4B, // Mask 3
    0x45F9, // Mask 4
    0x40CE, // Mask 5
    0x4F97, // Mask 6
    0x4AA0  // Mask 7
  ];

  function toUtf8Bytes(str) {
    var bytes = [];
    var i, c;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c < 0x80) {
        bytes.push(c);
      } else if (c < 0x800) {
        bytes.push(0xC0 | (c >> 6));
        bytes.push(0x80 | (c & 0x3F));
      } else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + (((c & 0x3FF) << 10) | (c2 & 0x3FF));
        bytes.push(0xF0 | (cp >> 18));
        bytes.push(0x80 | ((cp >> 12) & 0x3F));
        bytes.push(0x80 | ((cp >> 6) & 0x3F));
        bytes.push(0x80 | (cp & 0x3F));
      } else {
        bytes.push(0xE0 | (c >> 12));
        bytes.push(0x80 | ((c >> 6) & 0x3F));
        bytes.push(0x80 | (c & 0x3F));
      }
    }
    return bytes;
  }

  function chooseVersion(byteLen) {
    var v, spec, dataCap, charCountBits, neededBits;
    for (v = 1; v <= 10; v++) {
      spec = VERSION_TABLE_M[v];
      dataCap = spec[2] * spec[3] + spec[4] * spec[5];
      charCountBits = (v <= 9) ? 8 : 16;
      neededBits = 4 + charCountBits + byteLen * 8;
      if (neededBits <= dataCap * 8) {
        return v;
      }
    }
    throw new Error('URL too long for QR Version 1-10');
  }

  function buildCodewords(bytes, version) {
    var spec = VERSION_TABLE_M[version];
    var ecPerBlock = spec[1];
    var g1Blocks = spec[2];
    var g1Data = spec[3];
    var g2Blocks = spec[4];
    var g2Data = spec[5];
    var totalDataCW = g1Blocks * g1Data + g2Blocks * g2Data;

    // Bit buffer
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) {
        bits.push((val >> i) & 1);
      }
    }

    // Mode indicator: Byte = 0100
    pushBits(0x4, 4);
    // Character count indicator
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    // Data bytes
    var i;
    for (i = 0; i < bytes.length; i++) {
      pushBits(bytes[i], 8);
    }
    // Terminator (up to 4 zeros)
    var maxBits = totalDataCW * 8;
    var termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    // Pad to byte boundary
    while (bits.length % 8 !== 0) {
      bits.push(0);
    }
    // Pack into codewords
    var dataCW = [];
    for (i = 0; i < bits.length; i += 8) {
      var b = 0;
      for (var j = 0; j < 8; j++) {
        b = (b << 1) | bits[i + j];
      }
      dataCW.push(b);
    }
    // Pad codewords 0xEC, 0x11 alternating
    var padIdx = 0;
    var pads = [0xEC, 0x11];
    while (dataCW.length < totalDataCW) {
      dataCW.push(pads[padIdx & 1]);
      padIdx++;
    }

    // Split into RS blocks
    var dataBlocks = [];
    var ecBlocks = [];
    var offset = 0;
    var blk, slice;
    for (blk = 0; blk < g1Blocks; blk++) {
      slice = dataCW.slice(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, ecPerBlock));
    }
    for (blk = 0; blk < g2Blocks; blk++) {
      slice = dataCW.slice(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, ecPerBlock));
    }

    // Interleave data codewords, then EC codewords
    var finalCW = [];
    var maxDataLen = Math.max(g1Data, g2Data);
    for (i = 0; i < maxDataLen; i++) {
      for (blk = 0; blk < dataBlocks.length; blk++) {
        if (i < dataBlocks[blk].length) {
          finalCW.push(dataBlocks[blk][i]);
        }
      }
    }
    for (i = 0; i < ecPerBlock; i++) {
      for (blk = 0; blk < ecBlocks.length; blk++) {
        finalCW.push(ecBlocks[blk][i]);
      }
    }
    return finalCW;
  }

  function createMatrix(size) {
    var m = [];
    for (var r = 0; r < size; r++) {
      var row = [];
      for (var c = 0; c < size; c++) {
        row.push(0);
      }
      m.push(row);
    }
    return m;
  }

  function placeFinder(modules, isFunc, row, col) {
    var size = modules.length;
    for (var r = -1; r <= 7; r++) {
      for (var c = -1; c <= 7; c++) {
        var nr = row + r;
        var nc = col + c;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        isFunc[nr][nc] = 1;
        if (r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
            (r === 0 || r === 6 || c === 0 || c === 6 ||
             (r >= 2 && r <= 4 && c >= 2 && c <= 4))) {
          modules[nr][nc] = 1;
        } else {
          modules[nr][nc] = 0;
        }
      }
    }
  }

  function placeAlignment(modules, isFunc, centerR, centerC) {
    for (var r = -2; r <= 2; r++) {
      for (var c = -2; c <= 2; c++) {
        var nr = centerR + r;
        var nc = centerC + c;
        isFunc[nr][nc] = 1;
        var dist = Math.max(Math.abs(r), Math.abs(c));
        modules[nr][nc] = (dist !== 1) ? 1 : 0;
      }
    }
  }

  function placeFormatBits(modules, isFunc, maskId) {
    var size = modules.length;
    var bits = FORMAT_BITS_M[maskId];
    var i, bit;

    // Around top-left finder
    for (i = 0; i <= 5; i++) {
      bit = (bits >> (14 - i)) & 1;
      modules[8][i] = bit;
      isFunc[8][i] = 1;
    }
    modules[8][7] = (bits >> 8) & 1; isFunc[8][7] = 1;
    modules[8][8] = (bits >> 7) & 1; isFunc[8][8] = 1;
    modules[7][8] = (bits >> 6) & 1; isFunc[7][8] = 1;
    for (i = 9; i < 15; i++) {
      bit = (bits >> (14 - i)) & 1;
      modules[14 - i][8] = bit;
      isFunc[14 - i][8] = 1;
    }

    // Bottom-left and top-right
    for (i = 0; i < 7; i++) {
      bit = (bits >> (14 - i)) & 1;
      modules[size - 1 - i][8] = bit;
      isFunc[size - 1 - i][8] = 1;
    }
    for (i = 7; i < 15; i++) {
      bit = (bits >> (14 - i)) & 1;
      modules[8][size - 15 + i] = bit;
      isFunc[8][size - 15 + i] = 1;
    }
  }

  function placeVersionBits(modules, isFunc, version) {
    if (version < 7) return;
    var size = modules.length;
    var bits = VERSION_BITS[version];
    for (var i = 0; i < 18; i++) {
      var bit = (bits >> i) & 1;
      var a = Math.floor(i / 3);
      var b = size - 11 + (i % 3);
      modules[a][b] = bit;
      isFunc[a][b] = 1;
      modules[b][a] = bit;
      isFunc[b][a] = 1;
    }
  }

  function maskCondition(maskId, r, c) {
    switch (maskId) {
      case 0: return ((r + c) % 2) === 0;
      case 1: return (r % 2) === 0;
      case 2: return (c % 3) === 0;
      case 3: return ((r + c) % 3) === 0;
      case 4: return ((Math.floor(r / 2) + Math.floor(c / 3)) % 2) === 0;
      case 5: return (((r * c) % 2) + ((r * c) % 3)) === 0;
      case 6: return ((((r * c) % 2) + ((r * c) % 3)) % 2) === 0;
      case 7: return ((((r + c) % 2) + ((r * c) % 3)) % 2) === 0;
      default: return false;
    }
  }

  function evaluatePenalty(m) {
    var size = m.length;
    var penalty = 0;
    var r, c, runColor, runLen, darkCount = 0;

    // Rule 1: Adjacent modules in row/column
    for (r = 0; r < size; r++) {
      runColor = m[r][0];
      runLen = 1;
      for (c = 1; c < size; c++) {
        if (m[r][c] === runColor) {
          runLen++;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runColor = m[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    for (c = 0; c < size; c++) {
      runColor = m[0][c];
      runLen = 1;
      for (r = 1; r < size; r++) {
        if (m[r][c] === runColor) {
          runLen++;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runColor = m[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }

    // Rule 2: 2x2 blocks
    for (r = 0; r < size - 1; r++) {
      for (c = 0; c < size - 1; c++) {
        var v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }

    // Rule 4: Dark balance
    for (r = 0; r < size; r++) {
      for (c = 0; c < size; c++) {
        if (m[r][c]) darkCount++;
      }
    }
    var ratio = Math.abs(darkCount * 20 - size * size * 10);
    penalty += Math.floor(ratio / (size * size)) * 10;

    return penalty;
  }

  function generateMatrix(text) {
    var bytes = toUtf8Bytes(String(text || ''));
    var version = chooseVersion(bytes.length);
    var size = version * 4 + 17;
    var codewords = buildCodewords(bytes, version);

    var baseModules = createMatrix(size);
    var isFunc = createMatrix(size);
    var i, j, r, c;

    // 1. Finder patterns + separators
    placeFinder(baseModules, isFunc, 0, 0);
    placeFinder(baseModules, isFunc, 0, size - 7);
    placeFinder(baseModules, isFunc, size - 7, 0);

    // 2. Timing patterns
    for (i = 8; i < size - 8; i++) {
      baseModules[6][i] = (i % 2 === 0) ? 1 : 0;
      isFunc[6][i] = 1;
      baseModules[i][6] = (i % 2 === 0) ? 1 : 0;
      isFunc[i][6] = 1;
    }

    // 3. Alignment patterns
    var pos = ALIGNMENT_POS[version];
    for (i = 0; i < pos.length; i++) {
      for (j = 0; j < pos.length; j++) {
        var ar = pos[i];
        var ac = pos[j];
        if ((ar === 6 && ac === 6) ||
            (ar === 6 && ac === size - 7) ||
            (ar === size - 7 && ac === 6)) {
          continue;
        }
        placeAlignment(baseModules, isFunc, ar, ac);
      }
    }

    // 4. Dark module + reserve format/version areas
    baseModules[size - 8][8] = 1;
    isFunc[size - 8][8] = 1;
    placeFormatBits(baseModules, isFunc, 0);
    placeVersionBits(baseModules, isFunc, version);

    // 5. Place data bits in zigzag pattern
    var bitIdx = 0;
    var totalBits = codewords.length * 8;
    var upward = true;
    for (var rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
      if (rightCol === 6) rightCol = 5;
      for (var vert = 0; vert < size; vert++) {
        r = upward ? (size - 1 - vert) : vert;
        for (var dx = 0; dx < 2; dx++) {
          c = rightCol - dx;
          if (!isFunc[r][c]) {
            var bit = 0;
            if (bitIdx < totalBits) {
              bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            baseModules[r][c] = bit;
          }
        }
      }
      upward = !upward;
    }

    // 6. Try all 8 masks and pick lowest penalty
    var bestMask = 0;
    var bestPenalty = 99999999;
    var bestMatrix = null;

    for (var maskId = 0; maskId < 8; maskId++) {
      var candidate = createMatrix(size);
      for (r = 0; r < size; r++) {
        for (c = 0; c < size; c++) {
          var val = baseModules[r][c];
          if (!isFunc[r][c] && maskCondition(maskId, r, c)) {
            val ^= 1;
          }
          candidate[r][c] = val;
        }
      }
      placeFormatBits(candidate, isFunc, maskId);
      var pen = evaluatePenalty(candidate);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestMask = maskId;
        bestMatrix = candidate;
      }
    }

    return bestMatrix;
  }

  function renderToContainer(container, text, pixelSize) {
    if (!container) return;
    var matrix = generateMatrix(text);
    var count = matrix.length;
    var quiet = 4;
    var totalModules = count + quiet * 2;
    var size = pixelSize || 200;

    container.innerHTML = '';

    // 優先使用 Canvas（Retina 清晰＋效能最好，iOS 5+ 原生支援）
    var canvas = document.createElement('canvas');
    if (canvas && canvas.getContext) {
      var scale = Math.max(2, Math.floor((size * 2) / totalModules));
      var canvasPx = totalModules * scale;
      canvas.width = canvasPx;
      canvas.height = canvasPx;
      canvas.style.width = size + 'px';
      canvas.style.height = size + 'px';

      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasPx, canvasPx);
      ctx.fillStyle = '#111613';

      for (var r = 0; r < count; r++) {
        for (var c = 0; c < count; c++) {
          if (matrix[r][c]) {
            ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
          }
        }
      }
      container.appendChild(canvas);
      return;
    }

    // 後備方案：純 HTML Table
    var table = document.createElement('table');
    table.style.borderCollapse = 'collapse';
    table.style.width = size + 'px';
    table.style.height = size + 'px';
    table.style.backgroundColor = '#FFFFFF';
    for (var trIdx = -quiet; trIdx < count + quiet; trIdx++) {
      var tr = document.createElement('tr');
      for (var tdIdx = -quiet; tdIdx < count + quiet; tdIdx++) {
        var td = document.createElement('td');
        td.style.padding = '0';
        var isDark = (trIdx >= 0 && trIdx < count && tdIdx >= 0 && tdIdx < count && matrix[trIdx][tdIdx]);
        td.style.backgroundColor = isDark ? '#111613' : '#FFFFFF';
        tr.appendChild(td);
      }
      table.appendChild(tr);
    }
    container.appendChild(table);
  }

  global.SimpleQR = {
    generateMatrix: generateMatrix,
    render: renderToContainer
  };
})(window);
