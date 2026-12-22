const FIELD =
    /<([A-Za-z][\w]*)>\s*(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))\s*<\/\1>/g;

/**
 * Reads the fields of a WeChat callback. Its XML is flat (one level under
 * `<xml>`, text in CDATA or bare), so a full parser is not needed; nested
 * blocks some events carry are skipped.
 */
export function parseWechatXml(xml: string): Record<string, string> {
    const fields: Record<string, string> = {};
    for (const m of xml.matchAll(FIELD)) {
        if (m[1] === 'xml') continue;
        fields[m[1]] = m[2] ?? m[3] ?? '';
    }
    return fields;
}
