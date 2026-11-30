import { describe, expect, it } from 'vitest';
import { detectLanguages, isQuery, normalize, parseAmount, parseDesign, parseDesignCommand, parseQuery, parseUpdate, parseYesNo } from '../src';

describe('design brief extraction', () => {
  it('extracts English requirements', () => {
    const r = parseDesign('I want a three-bedroom home, an open kitchen, a pooja room and a balcony facing the garden.');
    expect(r.bedrooms).toBe(3);
    expect(r.features).toMatchObject({ openKitchen: true, pooja: true, balcony: true, garden: true });
    expect(r.balconySide).toBe('front');
  });
  it('extracts plot, floors and budget', () => {
    expect(parseDesign('3 BHK on 30 by 40 plot, G+1, budget 35 lakhs')).toMatchObject({ bedrooms: 3, plot: { w: 30, d: 40 }, floors: 2, budget: 3_500_000 });
    expect(parseDesign('1200 sq ft').plot).toEqual({ w: 30, d: 40 });
  });
  it('handles Hindi and Telugu (native script + English loanwords)', () => {
    expect(parseDesign('मुझे 3 बेडरूम का घर चाहिए, ओपन किचन, पूजा घर और गार्डन')).toMatchObject({ bedrooms: 3, features: { openKitchen: true, pooja: true, garden: true } });
    expect(parseDesign('నాకు మూడు బెడ్రూమ్ ఇల్లు కావాలి, ఓపెన్ కిచెన్, పూజ గది, బాల్కనీ')).toMatchObject({ bedrooms: 3, features: { openKitchen: true, pooja: true, balcony: true } });
  });
});

describe('design voice commands', () => {
  it.each([
    ['Make the kitchen bigger', { action: 'resize' }],
    ['Add a bathroom beside the master bedroom', { action: 'add', type: 'bath' }],
    ['Move the balcony to the front', { action: 'move', side: 'front' }],
    ['add one more floor', { action: 'addFloor' }],
    ['కిచెన్ పెద్దగా చేయండి', { action: 'resize' }],
  ])('%s', (text, expected) => expect(parseDesignCommand(text)).toMatchObject(expected));
  it('resolves numbered rooms', () => expect(parseDesignCommand('make bedroom 2 smaller')).toMatchObject({ ref: { number: 2 } }));
});

describe('construction updates', () => {
  it('splits the canonical example into 3 structured records', () => {
    const { items } = parseUpdate('The first-floor slab is completed, 20 bags of cement arrived, and I paid the contractor ₹25,000.');
    expect(items).toMatchObject([
      { kind: 'progress', work: 'slab', floor: 1, status: 'done' },
      { kind: 'material', material: 'Cement', qty: 20, unit: 'bags' },
      { kind: 'payment', amount: 25000, payee: 'Contractor', category: 'Labour' },
    ]);
  });
  it('understands Hindi, Telugu and Hinglish', () => {
    for (const s of ['आज 20 बोरी सीमेंट आई और ठेकेदार को 25 हजार दिए', 'ఈరోజు 20 బస్తాలు సిమెంట్ వచ్చాయి, కాంట్రాక్టర్ కి 25 వేలు ఇచ్చాను']) {
      expect(parseUpdate(s).items).toMatchObject([{ kind: 'material', qty: 20 }, { kind: 'payment', amount: 25000, payee: 'Contractor' }]);
    }
    expect(parseUpdate('kal 3 tractor reti aayi aur mistri ko 5000 diye').items).toMatchObject([{ material: 'Sand', qty: 3, unit: 'loads' }, { amount: 5000, payee: 'Mason' }]);
  });
  it('flags a payment with no amount as unclear instead of guessing', () => {
    expect(parseUpdate('paid the electrician').items[0]).toMatchObject({ kind: 'payment', amount: null, unclear: ['amount'] });
  });
  it('parses spoken amounts', () => {
    expect(parseAmount('pachees hazaar')).toBe(25000);
    expect(parseAmount('2.5 lakh')).toBe(250000);
    expect(parseAmount('ఇరవై ఐదు వేలు')).toBe(25000);
  });
});

describe('queries', () => {
  it('classifies queries vs updates', () => {
    expect(isQuery('How much have I spent this month?')).toBe(true);
    expect(isQuery('इस महीने कितना खर्च हुआ')).toBe(true);
    expect(isQuery('I paid contractor 5000')).toBe(false);
  });
  it('parses query intent', () => {
    expect(parseQuery('How much have I spent this month?')).toMatchObject({ type: 'spend', range: 'month' });
    expect(parseQuery('What work is pending?')).toMatchObject({ type: 'pending' });
    expect(parseQuery('ఈ నెల ఎంత ఖర్చు అయింది')).toMatchObject({ type: 'spend', range: 'month' });
    expect(parseQuery('how much did I pay the contractor')).toMatchObject({ type: 'spend', payee: 'Contractor' });
  });
});

describe('language + confirmation', () => {
  it('detects code-mixing', () => {
    expect(detectLanguages('ఈరోజు 20 బస్తాలు cement వచ్చాయి').label).toBe('Telugu + English');
    expect(detectLanguages('kal 3 tractor reti aayi aur mistri ko 5000 diye').codes).toContain('hi');
  });
  it('yes/no in many languages', () => {
    expect(parseYesNo('haan')).toBe('yes');
    expect(parseYesNo('అవును')).toBe('yes');
    expect(parseYesNo('no, change it')).toBe('no');
  });
  it('normalizes number words', () => expect(normalize('twenty five thousand rupees')).toContain('25000'));
});
