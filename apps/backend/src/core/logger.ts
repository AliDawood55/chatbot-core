export type Log = (record: Readonly<Record<string, string | number>>) => void;

export const writeLog: Log = (record) => {
  process.stdout.write(JSON.stringify({ timestamp: new Date().toISOString(), ...record }) + '\n');
};
