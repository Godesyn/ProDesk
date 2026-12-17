import { describe, expect, it } from 'vitest';
import { exampleFile, readFile, readPasted } from './people-list';

describe('a pasted list', () => {
  it('finds addresses however they were pasted, each once', () => {
    expect(readPasted('Leo Marsh <Leo@shop.com>, ava@shop.com; sam@shop.com\nava@shop.com  nina@shop.com')).toEqual([
      { email: 'leo@shop.com', fullName: 'Leo Marsh' },
      { email: 'ava@shop.com' },
      { email: 'sam@shop.com' },
      { email: 'nina@shop.com' },
    ]);
  });
});

describe('a file', () => {
  const csv = (text: string) => new File([text], 'team.csv');

  it('knows columns by the names other apps give them', async () => {
    const result = await readFile(csv('First name,Last name,Work Email,Position,Phone number\nRenée,"O\'Hara, Jr",Renee@shop.com,Chef,0400 000 001\nNo,Email,,Waiter,\n'));
    expect(result).toEqual({ people: [{ email: 'renee@shop.com', fullName: "Renée O'Hara, Jr", jobTitle: 'Chef', phone: '0400 000 001' }], withoutEmail: 1 });
  });

  it('says so when there are no email addresses in it', async () => {
    expect(await readFile(csv('Name,Phone\nAva,1\n'))).toBeNull();
  });

  it('reads the example it gives out', async () => {
    expect((await readFile(exampleFile()))!.people).toEqual([
      { email: 'ava@example.com', fullName: 'Ava Lin', jobTitle: 'Head Chef', department: 'Kitchen', mobile: '0400 000 001', linkedin: 'linkedin.com/in/ava-lin' },
    ]);
  });
});
