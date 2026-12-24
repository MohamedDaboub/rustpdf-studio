import { field, select, type Action } from './types';

const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const formats = ['cURL', 'Fetch', 'Axios', 'HTTPie'];
const sample = '{"titre":"Mon document","pages":4}';
const exampleURL = 'https://example.org/documents';
const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
function snippet(format: string, method: string, url: string, body: string, headers: Record<string, string>) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw Error('URL invalide.');
  }
  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    !methods.includes(method)
  )
    throw Error('Indiquez une URL HTTP ou HTTPS sans identifiants et une méthode prise en charge.');
  if (body && ['GET', 'HEAD'].includes(method))
    throw Error('Videz le corps ou choisissez une méthode acceptant du contenu.');
  const pairs = Object.entries(headers).map(([k, v]) => k + ':' + v);
  const target = parsed.href;
  switch (format) {
    case 'cURL':
      return [
        'curl',
        '--globoff',
        method === 'HEAD' ? '--head' : '-X ' + method,
        quote(target),
        ...pairs.map((h) => '-H ' + quote(h)),
        ...(body ? ['--data-raw ' + quote(body)] : []),
      ].join(' ');
    case 'HTTPie':
      return [
        'http',
        '--ignore-stdin',
        method,
        quote(target),
        ...pairs.map(quote),
        ...(body ? ['--raw=' + quote(body)] : []),
      ].join(' ');
    case 'Fetch':
      return (
        'const response = await fetch(' +
        JSON.stringify(target) +
        ', ' +
        JSON.stringify({ method, headers, body: body || undefined }, null, 2) +
        ');'
      );
    case 'Axios':
      return (
        'const response = await axios(' +
        JSON.stringify({ url: target, method, headers, data: body || undefined }, null, 2) +
        ');'
      );
    default:
      throw Error('Format inconnu.');
  }
}

// Read a limited set of literal arguments. No shell is created and no expansion takes place.
function fromCurl(input: string, format: string) {
  const tokens: string[] = [];
  let token = '',
    delimiter = '',
    active = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '\\' && delimiter !== "'") {
      const next = input[++i];
      if (next === undefined) throw Error('Échappement incomplet.');
      if (next === '\n') continue;
      if (next === '\r' && input[i + 1] === '\n') {
        i++;
        continue;
      }
      token += next;
      active = true;
    } else if (delimiter) {
      if (c === delimiter) delimiter = '';
      else token += c;
    } else if (c === '"' || c === "'") {
      delimiter = c;
      active = true;
    } else if (/\s/.test(c)) {
      if (active) tokens.push(token);
      active = false;
      token = '';
    } else {
      token += c;
      active = true;
    }
  }
  if (delimiter) throw Error('Guillemet non fermé.');
  if (active) tokens.push(token);
  if (tokens[0] !== 'curl') throw Error('La source doit commencer par curl.');
  const headers: Record<string, string> = Object.create(null);
  let url = '',
    method = '',
    body = '';
  for (let i = 1; i < tokens.length; i++) {
    const option = tokens[i];
    function arg() {
      if (++i >= tokens.length) throw Error('Argument manquant.');
      return tokens[i];
    }
    if (['-X', '--request'].includes(option)) method = arg().toUpperCase();
    else if (option === '--head' || option === '-I') method = 'HEAD';
    else if (option === '--globoff') continue;
    else if (['-d', '--data', '--data-raw'].includes(option)) {
      if (body) throw Error('Un seul corps est accepté.');
      body = arg();
      if (option !== '--data-raw' && body.startsWith('@'))
        throw Error('Les références à des fichiers ne sont pas importées.');
    } else if (['-H', '--header'].includes(option)) {
      const match = /^([A-Za-z0-9-]+):\s*([^\r\n]+)$/.exec(arg());
      if (!match || !/^(accept|accept-language|content-type|cache-control)$/i.test(match[1]))
        throw Error(
          'Seuls Accept, Accept-Language, Content-Type et Cache-Control sont importés. Retirez les données privées.',
        );
      headers[match[1].toLowerCase()] = match[2];
    } else if (!url && !option.startsWith('-')) url = option;
    else throw Error('Option non prise en charge. Utilisez une seule URL, -X, -H et -d.');
  }
  if (body) headers['content-type'] ??= 'application/x-www-form-urlencoded';
  return snippet(format, method || (body ? 'POST' : 'GET'), url, body, headers);
}

const generators: Action[] = formats.map((format) => ({
  family: 'Développement',
  name: 'Générer une requête ' + format,
  sample,
  hint: 'Corps JSON facultatif dans Source. Génère du code sans lancer la requête. Utilisez des données fictives.',
  fields: [field('URL', exampleURL), select('Méthode', 'POST', ...methods.filter((m) => m !== 'POST'))],
  run(source, [url, method]) {
    const data = source.trim();
    if (data) JSON.parse(data);
    return snippet(format, method, url, data, data ? { 'content-type': 'application/json' } : {});
  },
}));
export const actions: Action[] = [
  {
    name: 'Console JavaScript locale',
    family: 'Développement',
    hint: 'QuickJS isolé. Affiche console.log et la dernière valeur synchrone. Sans DOM, réseau ni fichiers. Limites de 1,5 s et 16 Mo.',
    sample:
      "const notes = [12, 16, 11];\nconsole.log('Nombre', notes.length);\nnotes.reduce((s,n) => s+n,0) / notes.length",
    run(source) {
      if (source.length > 100000) throw Error('Le programme dépasse 100 000 caractères.');
      return new Promise<string>((resolve, reject) => {
        const worker = new Worker(new URL('./script.worker.ts', import.meta.url), { type: 'module' });
        const stop = () => {
          clearTimeout(timer);
          worker.terminate();
        };
        const timer = setTimeout(() => {
          stop();
          reject(Error('Temps écoulé.'));
        }, 5000);
        worker.onmessage = ({ data }) => {
          stop();
          if (data.error) reject(Error(data.error));
          else resolve(data.result);
        };
        worker.onerror = () => {
          stop();
          reject(Error('Interpréteur indisponible.'));
        };
        worker.postMessage(source);
      });
    },
  },
  ...generators,
  {
    name: 'Convertir une commande cURL',
    family: 'Développement',
    fields: [select('Format', 'Fetch', 'Axios', 'HTTPie')],
    sample: snippet('cURL', 'POST', exampleURL, sample, {
      'content-type': 'application/json',
    }),
    hint: 'Import d’une URL, d’une méthode, d’en-têtes publics et d’un corps littéral. Aucune exécution. Retirez tout secret avant de coller.',
    run: (source, [format]) => fromCurl(source, format),
  },
  {
    name: 'Interpréter un User-Agent',
    family: 'Développement',
    sample:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
    hint: 'Analyse indicative des informations déclarées par un navigateur. Laissez vide pour examiner l’application.',
    run(source) {
      const ua = source.trim() || navigator.userAgent;
      const safari = /Version\/([\d.]+).*Safari/.exec(ua);
      const browser =
        /\b(Edg(?:A|iOS)?|OPR|Firefox|FxiOS)\/([\d.]+)/.exec(ua) ||
        /\b(Chrome|CriOS)\/([\d.]+)/.exec(ua) ||
        (safari && ['', 'Safari', safari[1]]);
      const os = ua
        .match(
          /Android [\d.]+|(?:iPhone |CPU )?OS [\d_]+|Windows NT [\d.]+|Mac OS X [\d_]+|CrOS [^;)]+|Linux/i,
        )?.[0]
        .replaceAll('_', '.');
      return [
        'Navigateur · ' + (browser ? browser[1] + ' ' + browser[2] : 'inconnu'),
        'Système · ' + (os || 'inconnu'),
        'Indicateur mobile · ' + (/Mobile|iPhone|Android/i.test(ua) ? 'oui' : 'non'),
        ua,
      ].join('\n');
    },
  },
];
