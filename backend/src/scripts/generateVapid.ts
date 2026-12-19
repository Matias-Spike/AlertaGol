import fs from 'node:fs';
import path from 'node:path';
import webPush from 'web-push';

const keys = webPush.generateVAPIDKeys();
const envPath = path.resolve(__dirname, '../../../.env');

if (fs.existsSync(envPath)) {
  let content = fs.readFileSync(envPath, 'utf8');
  const setOrAppend = (key: string, value: string) => {
    const regex = new RegExp(`^${key}=.*$`, 'm');
    if (regex.test(content)) {
      content = content.replace(regex, `${key}=${value}`);
    } else {
      content = content.trimEnd() + `\n${key}=${value}\n`;
    }
  };
  setOrAppend('VAPID_PUBLIC_KEY', keys.publicKey);
  setOrAppend('VAPID_PRIVATE_KEY', keys.privateKey);
  fs.writeFileSync(envPath, content, 'utf8');
  console.log('Claves VAPID generadas y guardadas en .env:');
} else {
  console.log('Archivo .env no encontrado. Copia estos valores en tu .env:');
}

console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
