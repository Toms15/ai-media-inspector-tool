import { inflateRawSync } from 'node:zlib';

/**
 * One gray pixel with Content Credentials, made for this and signed with a
 * test certificate of our own: an image c2patool can read, to see how it takes
 * our settings before any other image. Inside the code, so the package stays one file.
 */
export const TRIAL_IMAGE: Uint8Array = inflateRawSync(
  Buffer.from(
      '7VZ9TBNnGL9rS8FCBYQgGj/Ab9x6fXsthZKwIIK22ay6gQp+4Mt777WH12u5u0LBTIEg4sf2zxaziXOAotFF2Qe6yRZ1848tLvuIW7aYRREzo6' +
      'LbdNnGNoPurj0Z0y3L/l18Ltf3nqe/5/d8trlty7yLzabJJoIgzB53ydPKSap3gvJBFGzqKCcIk4Bg8Sr1rAkHqhXzNOVkEB2CRCqR0kQQh4n8' +
      'jlp91KCg3BpqcQwV+CsqLAoFKrLAhmEuysuzW5CNRhYHsuVaIGQcFoa206wrHyBbvspCHtfocmJ0UHooKAUlCYsyFxQkNekPNIcFUYfqoDjWIS' +
      '3mgKJoqo5WHTIRLfkX99zrH7B8UkifTGlu7XHsVuwNqnOXTwM3d7OxJz5KgUQMZczUMpyPkyH/TDAsIlzWEMKRJ/yyHCqwWlEdxYVkRAVFn1XA' +
      '9RIKMliyangpipcV/H3LQpVQoVcCn9EqKPrnCvxQ8lMMlOFoAeVnB2dt/Pmn8b0bD3VeHoCfK/aNqm9PDY4gPizFasCSDEU5M5vlseCT/ZNMjY' +
      'wAAzg6WTYrAAWOVSAI8j5W8kM618mokVZlDe0/5N1HXDr3YXjXzpPFt44dmzI0ckP6yrt3ZCDgbU/AKAQZNzEq5PdaCXNjU0P8w1NDPOQCsRGQ' +
      'p9RMD9RwgpKegLCnJPJ4JBCiOI4pcDic+Xba5bJgupq1OBzKslRjaLcw2Mk4MVuNIKDlKFeVDwtYhHJQrOIENtgdrczPBUIiJ8iwXpkDhYKCjB' +
      'UlLPspNYkqUWIB5aKpfE7ifAKUwyKOLJEwz86MdqTQqqKs/2lpoy7UKJ2obUrVn1va0o3CIh+ZPybOA3tsfWBNtSlMMpz7rsbWNHf1BvM7kckW' +
      '3aZ52zMb3zs8kn3zhr91ev32GG/Ov/GOLo9Ge+BVV/qJlTk/Oq1dXw/nVB3wx/Erl244dWp5yme7bxmLdH4GFciczGNOFjnIUyHBN2ZDCMJYrk' +
      '17njbtv/mNjvZDgRlnq+M+11pBXukm52RmV5AXQAt5Xrk3d+p1pE6XTs652PtD4vArrSNo4eBq4kv66vByYDImzG9zf1po0OuAy5YIxhn15QZj' +
      'ms5TZssA6apiSjJ7tHFnycoe2yaAFNWuTxpXpqhZYjAog2kTzXQusClXVConmu2uMSrIsaWC5Bhbwn02WzqYECNKLFNbkMUFoA+DCpBmjI/mpC' +
      'O15PRkvL6YMDQYao1Xzu8nnKXnm3LefOuCd+1rqetWdv46zpT4W1HXrFnle1x9S9rAmhVHe+/MsN9NrO2HQDJTkw9vEW68wNRf2xcGEkhSQk5N' +
      'I8l7Bh0gwHhVS1Y1pQHxTUpoRZ9tSFL78piRjIuL1xvAVNU43pBhSOdvZyxhv83IbLuztmP7yzu6N0Xu9oDp6tczDZkgoyk9+Y1vDnb83njJu7' +
      'tuAp1Q9jye/2Th2B7r3QQo1WUtm+I4uObjqkKp/ZBhbn+tmPd+z0edA8cvbrh8uqm3bdpSXTZxdiJLbAn0r4hbVOncldq3c9nNC5Wn7zZvOzO4' +
      'finvHrrdpf47VOivEY/kkTyS/738sqpor37R1oqEXceMfX1f7OjNO3KmcsbVoeEZ1OCR1udaCq97ktvPLorMKW1+/QSb+qJ4Yt1LrqeMm+2Odx' +
      'vy3m58tmS447qpLk19mfSULCiL7EHrlWcdQbp799eqATyl3pKjxetb/gA=',
    'base64',
  ),
);
