import webpush from 'web-push';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

if (process.argv.includes('--write-local')) {
  const envPath = resolve('.env.local');
  let contents = await readFile(envPath, 'utf8').catch(() => '');
  const current = Object.fromEntries(contents.split(/\r?\n/).map((line) => {
    const at = line.indexOf('=');
    return at > 0 ? [line.slice(0, at), line.slice(at + 1)] : ['', ''];
  }));
  if (current.WEB_PUSH_VAPID_PUBLIC_KEY && current.WEB_PUSH_VAPID_PRIVATE_KEY && current.WEB_PUSH_VAPID_SUBJECT) {
    console.log('Local VAPID configuration already exists; no keys were changed.');
  } else {
    const keys = webpush.generateVAPIDKeys();
    const values = {
      WEB_PUSH_VAPID_PUBLIC_KEY: keys.publicKey,
      WEB_PUSH_VAPID_PRIVATE_KEY: keys.privateKey,
      WEB_PUSH_VAPID_SUBJECT: current.WEB_PUSH_VAPID_SUBJECT || 'mailto:safesos-demo@example.org',
    };
    const lines = contents.split(/\r?\n/).filter((line) => !Object.hasOwn(values, line.split('=', 1)[0]));
    contents = `${lines.filter(Boolean).join('\n')}\n${Object.entries(values).map(([name, value]) => `${name}=${value}`).join('\n')}\n`;
    await writeFile(envPath, contents, 'utf8');
    console.log('Generated and saved local VAPID keys in ignored .env.local. Keys were not printed.');
  }
} else {
const keys = webpush.generateVAPIDKeys();
console.log(`WEB_PUSH_VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`WEB_PUSH_VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log('WEB_PUSH_VAPID_SUBJECT=mailto:replace-with-a-monitored-address@example.org');
console.error('Store the private key only in ignored .env.local and Railway variables. Keep the same pair for all deployments.');
}
