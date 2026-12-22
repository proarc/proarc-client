import { DublinCore } from './dublin-core.model';

describe('DublinCore XML', () => {
  it('preserves repeated values, languages and XML special characters', () => {
    const value = 'Český titul & <text> "test"';
    const xml = DublinCore.toXml({dcRecord: {dc: {
      title: [{value, lang: 'cs'}, {value: 'Second title'}],
      identifier: [{value: 'uuid:test'}], rights: [{value: 'Public domain'}]
    }}});
    const document = new DOMParser().parseFromString(xml, 'application/xml');
    expect(document.getElementsByTagName('parsererror').length).toBe(0);
    expect(document.documentElement.namespaceURI).toBe('http://www.openarchives.org/OAI/2.0/oai_dc/');
    const titles = document.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', 'title');
    expect(titles.length).toBe(2);
    expect(titles[0].textContent).toBe(value);
    expect(titles[0].getAttributeNS('http://www.w3.org/XML/1998/namespace', 'lang')).toBe('cs');
    expect(document.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', 'rights')[0].textContent).toBe('Public domain');
  });

  it('accepts Java collection names and an empty DC record', () => {
    expect(DublinCore.toXml({dcRecord: {dc: {titles: [{value: 'Title'}]}}})).toContain('>Title</dc:title>');
    expect(DublinCore.toXml({dcRecord: {dc: {}}})).toContain('oai_dc:dc');
  });

  it('rejects missing DC rather than showing an empty record after an API error', () => {
    expect(() => DublinCore.toXml({dcRecord: {}})).toThrow();
    expect(() => DublinCore.toXml({response: {status: -1}})).toThrow();
  });
});
