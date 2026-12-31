// tools/preview/export.js

function escapeSingleQuoted(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * Format accepted candidates as a JS code string
 * matching the existing levels.js schema.
 */
export function formatExport(accepted) {
  const entries = accepted.map(c => {
    const layoutStr = c.layout
      .map(row => '      [' + row.map(cell => cell === null ? 'null' : "'" + escapeSingleQuoted(cell) + "'").join(', ') + ']')
      .join(',\n');
    const benchStr = c.bench
      .map(p => "      { color: '" + escapeSingleQuoted(p.color) + "', ammo: " + p.ammo + ' }')
      .join(',\n');
    const milestone = c.milestone || c.meta?.milestone;
    return '  {\n' +
      "    id: '" + escapeSingleQuoted(c.id) + "',\n" +
      "    name: '" + escapeSingleQuoted(c.name) + "',\n" +
      "    description: '" + escapeSingleQuoted(c.description) + "',\n" +
      (milestone ? '    milestone: true,\n' : '') +
      (c.dailyEligible === true ? '    dailyEligible: true,\n' : '') +
      '    layout: [\n' + layoutStr + ',\n    ],\n' +
      '    bench: [\n' + benchStr + ',\n    ],\n' +
      '  }';
  });

  return '// Generated levels — paste into src/data/levels.js LEVELS array\n' +
    '// Generated on ' + new Date().toISOString().slice(0, 10) + '\n\n' +
    entries.join(',\n') + '\n';
}
