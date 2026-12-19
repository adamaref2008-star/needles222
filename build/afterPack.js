// Keep only English UI strings in the Electron framework on macOS, so the
// downloads stay small. Needle's own interface is English.
const fs = require('fs');
const path = require('path');
exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'darwin') return;
  const res = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`, 'Contents', 'Frameworks', 'Electron Framework.framework', 'Versions', 'A', 'Resources');
  if (!fs.existsSync(res)) return;
  for (const f of fs.readdirSync(res)) {
    if (f.endsWith('.lproj') && f !== 'en.lproj') fs.rmSync(path.join(res, f), { recursive: true, force: true });
  }
};
