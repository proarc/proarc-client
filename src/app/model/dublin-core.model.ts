export class DublinCore {
  static toXml(response: any): string {
    const dc = response?.dcRecord?.dc;
    if (!dc || typeof dc !== 'object') {
      throw new Error('Dublin Core is unavailable');
    }
    const document = window.document.implementation.createDocument(
      'http://www.openarchives.org/OAI/2.0/oai_dc/', 'oai_dc:dc', null);
    const root = document.documentElement;
    root.setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:dc', 'http://purl.org/dc/elements/1.1/');
    const serializer = new XMLSerializer();
    const elements = ['title', 'creator', 'subject', 'description', 'publisher', 'contributor',
      'date', 'type', 'format', 'identifier', 'source', 'language', 'relation', 'coverage', 'rights'];
    for (const name of elements) {
      // Accept XML element names and Java collection names.
      const values = dc[name] ?? dc[`${name}s`] ?? [];
      for (const value of values) {
        const element = document.createElementNS('http://purl.org/dc/elements/1.1/', `dc:${name}`);
        element.textContent = value.value ?? '';
        if (value.lang) {
          element.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:lang', value.lang);
        }
        root.appendChild(document.createTextNode('\n  '));
        root.appendChild(element);
      }
    }
    root.appendChild(document.createTextNode('\n'));
    return serializer.serializeToString(root);
  }
}
