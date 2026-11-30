"""EmergingData thematic report spec: the currencies, November 2026 edition. The forex market of the past weeks, read in
this order: the dollar and the Fed, the emerging currencies, the stories of the month, the sourcing currencies, the dates
ahead. The figures in the tiles, tables and charts come from the daily market feed (Open Exchange Rates, ECB reference
rates, FRED) and update every day for Monitoring readers; the text is the edition of the date shown and is written by hand
from the month's research. Draft of 30 November 2026; the editor rewrites the text on the site."""
SPEC = {
 'kind': 'theme',
 'theme': 'currencies',
 'countries': ['BGD', 'KHM', 'HND', 'KEN', 'PAK'],
 'name': 'The currencies',
 'slug': 'currencies',
 'sub': 'The dollar, the emerging currencies and the currencies of sourcing: what moved in the past weeks, and why',
 'meta': 'Edition of 30 November 2026. Market data to {fetched}.',
 'overview': {
  'date': '30 November 2026',
  'standfirst': 'The dollar rose more than 2% in November to a twenty-month high, as the market made a Federal Reserve rate rise on 9 December a near certainty and the doubts on the AI trade sent money into US bonds rather than out of them. '
                'The emerging currencies that live on carry and commodities paid for it: the Colombian peso lost about a tenth, the Mexican peso 5%, the South African rand had its worst November since 2001 and the Indonesian rupiah fell to a record past 18,400 despite a fourth rate rise of the year. '
                'The currencies of apparel sourcing barely moved. The taka, the Pakistani rupee, the shilling, the riel and the lempira are within a per cent of where they were a month ago, the dong crept to a record on its reference rate while the banks held it, and the Egyptian pound went the other way, recovering 3% as the oil price fell by a fifth.',
  'paras': [
   (None, [
    'Three things happened in November. The Fed, which raised its rate in September and held in October with two dissents for a further rise, let the market price the next step: by the end of the month a quarter point on 9 December was taken as certain and the futures curve pointed to about 4.7% by September 2027. '
    'The ten-year Treasury yield, which had touched 5.31% on 5 October, stayed near 5%, and a dollar that pays that much is the safe haven: gold lost 11% in the month, the S&P 500 was 7% below its October peak, and the dollar index reached 104.5 on 23 November, a level last seen in the spring of 2025.',
    'The second was the oil price. Brent fell by about a fifth in November, from above 110 dollars in October to 95 at the month end, as exports from the Gulf returned to about 15 million barrels a day, their level before the war, even with the attacks on tankers continuing and some 4 million barrels a day still off the market. '
    'Cheaper oil is relief for every importer among the sourcing countries and a loss for the exporters, Colombia first.',
    'The third was specific to each loser. The rupiah carried the MSCI consultation on removing Indonesia from the emerging market indices; the Colombian peso carried a budget fight in Congress after a rally that had made it the best currency of the year; the rand carried the fall of gold and platinum and a coalition negotiation after the municipal elections. '
    'The common thread is that the currencies that had gained most in 2026 on high local rates gave the gains back when the dollar began to pay as well.',
   ]),
   ('The reading for sourcing', [
    'For a buyer the month changed little in the cost base of the first-wave countries: the five currencies are managed by central banks that buy dollars into reserves, and their dollar costs move with local inflation, not with the market. '
    'The move that matters is Indonesia, where a rupiah 10% weaker than in January cuts the dollar cost of wages and raises that of imported cotton, polyester and energy, and where a disorderly move is now the risk if MSCI proceeds. '
    'The dong is the quiet one to follow: the official rate is at a record while the parallel market trades 2% above the banks, the sign of a dollar shortage the State Bank is rationing rather than pricing.',
   ]),
  ],
  'byline': 'Market data: Open Exchange Rates for the rates per dollar, the ECB reference rates for the dollar index, FRED for the Fed funds target, the Treasury yields and the VIX. Research of the month from the central banks, MSCI and the press, sources at the end.',
 },
 'sections': [
  {'title': 'The dollar', 'short': 'The dollar',
   'lead': 'A rate rise priced for 9 December, yields near 5%, money coming home from the AI trade: the dollar had its month.',
   'text': [
    'The Federal Reserve raised its target range by a quarter point on 16 September, to 3.75% to 4.00%, on a unanimous vote, and held it on 28 October by ten votes to two, Governor Cook and Cleveland\'s Hammack preferring another rise. '
    'The statement said activity was expanding at a strong pace and inflation remained elevated, and dropped the September line on a timely return to 2%; consumer prices had risen 3.7% in the year to September, 0.6% in the month, with producer prices up 6.3%. '
    'Chair Warsh said he was unwilling to call financial conditions tight. The market took the hint: the probability of a rise on 9 December went from about three quarters before the meeting to 97% to 99% by the end of November, a further rise in January is priced at two in three, and the futures curve has the rate near 4.7% by September 2027.',
    'The ten-year yield peaked at 5.31% on 5 October and spent November near 5%; the two-year, which follows the Fed, stayed close to it. With the policy rate at 4% and heading higher, the dollar paid more than any other haven, and it behaved as one. '
    'When the AI stocks sold off in the second half of the month, the S&P 500 7% below its 6 October peak on 29 November, the money went into Treasuries and the dollar, not into gold, which lost 11% in the month, nor into platinum, down 15%, nor copper. '
    'The ICE dollar index reached 104.53 on 23 November, a twenty-month high, and closed the month at 104.1, up more than 2%, and the index of the tiles, computed on the ECB reference rates, ended the month at its high; the euro ended at 1.09 and the yen at 159.4, within sight of the 160 that the Japanese authorities have defended, with the Bank of Japan, which has said it will keep raising its rate, meeting on 18 December.',
    'Oil went the other way. Brent fell from above 110 dollars in October to 95 at the end of November, a loss of about a fifth in the month, the first monthly fall in five, as crude exports from the Gulf recovered to about 15 million barrels a day in September and October, their highest since before the war began. '
    'The attacks on tankers in the Strait of Hormuz continue, traffic has nonetheless increased, about 4 million barrels a day are still not reaching the market, and OPEC+ ended November without an agreement on 2027. '
    'A dollar at a twenty-month high and oil down by a fifth is an unusual pair, and a favourable one for the oil importers among the sourcing countries.',
   ],
   'blocks': [
    ('dollar', {'months': 12}),
   ]},
  {'title': 'Emerging currencies', 'short': 'Emerging',
   'lead': 'The carry currencies gave back the year\'s gains; the Asian surplus currencies held.',
   'text': [
    'The table ranks the forty currencies of the universe by their move of the month, the change of each currency\'s value against the dollar, losers first. The losers of November are of two kinds. '
    'The first are the high-yielders that had been the trade of 2026, bought for their rates while the Fed was expected to cut: the Colombian peso, the rand, the Brazilian real, the Chilean and Mexican pesos. '
    'Each had a local reason, the budget in Bogota and in Brasilia, copper for Chile, Banxico\'s cuts for Mexico, but the common one is that a dollar at 4% and rising removes the point of the carry, and that the AI selloff removed the appetite for risk that financed it; the central European currencies followed the euro down by 3% to 4%. '
    'The real is the exception of the last week: it had passed 6 to the dollar on 23 November, a month after Lula\'s re-election, and recovered 6% in five days on the central bank\'s dollar auctions, a 50 billion reais adjustment for 2027 passed by Congress and the naming of Bradesco\'s chairman, Luiz Carlos Trabuco, as finance minister from January, before any fiscal plan was published.',
    'The second kind is the rupiah, which fell for reasons of its own, the MSCI consultation and a current account that no longer covers the outflow from equities, and which Bank Indonesia defended with a fourth rate rise of the year and intervention on three markets at once. '
    'At the other end the Indian rupee and the Egyptian pound were the gainers of the month, and the currencies of the Asian surplus economies held or gained: the won and the Taiwan dollar on the chip exports that the AI trade still buys, the yuan on a trade surplus and a central bank that sets its rate; the won is about 8% stronger than at the start of the year and the yuan about 5%. '
    'The chart rebases the value of the six largest movers of the quarter to 100 three months ago; a falling line is a currency losing against the dollar.',
   ],
   'blocks': [
    ('fxtable', {'group': 'all', 'sort': 'm1', 'limit': 40, 'title': 'Forty currencies, by the move of the month, losers first'}),
    ('fxchart', {'codes': 'IDR,COP,ZAR,BRL,CLP,EGP', 'months': 3, 'index': 1, 'title': 'The movers of the quarter', 'unit': 'value against the US dollar, index = 100 three months ago; a fall is a weaker currency', 'decimals': 1}),
   ]},
  {'title': 'The stories', 'short': 'Stories',
   'lead': 'Four currencies whose move told something: the rupiah, the Colombian peso, the rand, and the Egyptian pound, which went the other way.',
   'currencies': [
    {'code': 'IDR', 'text': [
      'The rupiah went through 18,000 to the dollar in the second week of November, touched 18,241 on 12 November with Bank Indonesia selling dollars, and set a record of 18,400 on 26 November. '
      'It has lost 9.5% against the dollar since the start of the year by the governor\'s own count on 23 November, 7.6% of it in the first half, and sits at the bottom of the Asian table.',
      'The driver of the month is MSCI. On 15 October the index provider opened a consultation on reclassifying Indonesia from emerging market to standalone status, citing opaque shareholding structures, suspected coordinated trading and the absence of enforcement, and said it expected to proceed unless the market showed material improvement; the feedback runs to 30 April 2027 and the decision is due by 30 June. '
      'In the meantime MSCI keeps its freeze on additions and on increases in the weights of Indonesian stocks and keeps deleting the companies its concentration screen identifies, 38 of them so far. '
      'A meeting between President Prabowo and MSCI\'s chief executive raised hopes in October; the proposal stood, and foreign money has been leaving the stock market since, while bonds and Bank Indonesia\'s own securities still drew a net IDR 131 trillion in the year to 23 November.',
      'Behind it are the dollar and the Fed, the corporate demand for dollars at the month end, and, as the domestic economists put it, slowing exports, weak investment and a loss of confidence in the management of policy. '
      'Bank Indonesia raised its rate by a quarter point on 18 November, to 6%, the fourth rise of 2026 and 125 basis points in all, and intervenes on the spot market, the domestic forwards and the offshore forwards together; reserves stood at 146.8 billion dollars in October. '
      'Its range for 2027 is 17,800 to 18,200 to the dollar, which assumes that the MSCI question is settled without an exit. For sourcing, a rupiah 10% weaker in the year cuts the dollar cost of a garment wage by as much and raises that of imported cotton, polyester and fuel; the risk is not the level but a disorderly move if the exclusion is confirmed.',
    ]},
    {'code': 'COP', 'text': [
      'The Colombian peso was the best currency of the year until August, up about a fifth over two years to a high on 22 August, bought for a policy rate among the highest of the region and for the budget amendment of the new government. '
      'It lost about a tenth in November, from under 3,200 to the dollar at the start of the month to 3,631 on 26 November, the official rate\'s weakest since May, after six consecutive days of losses in thin trading around Thanksgiving, before recovering part of the move in the last days.',
      'The trigger is fiscal. President de la Espriella\'s austerity package, meant to close a widening deficit, faces a divided Congress that must vote on it in December, and the market expects a compromise that waters it down; the talks with the IMF on a programme that would cheapen the financing are the counterweight. '
      'Around it the carry is fading, with growth forecasts for the region softening and no further rate rises expected from the central bank, the Fed is raising, the AI selloff took the appetite for risk, a shortage of dollars in the local system has raised the cost of borrowing for firms, and oil, which pays for the imports, has fallen from its October highs.',
    ]},
    {'code': 'ZAR', 'text': [
      'The rand lost more than 4% in November, its worst November since 2001, when it had lost 8%, and traded at 17.63 to the dollar on 25 November, its weakest in more than a year. '
      'The Reserve Bank held its rate on 19 November on a split vote and the currency fell through the decision.',
      'The reasons are the dollar, which the market expects to pay more after December and again in January, the metals, with gold down 11% in the month, platinum 15% and copper and aluminium lower, which the analysts call devastating for the mineral export revenues, the global selloff in technology stocks, and at home the coalition negotiations that followed the municipal elections, which the market reads as uncertainty over the next government. '
      'For sourcing the rand matters less as a cost than as a signal: it is the most traded of the African currencies and the first to move when the appetite for the continent turns.',
    ]},
    {'code': 'EGP', 'text': [
      'The Egyptian pound went the other way. It had lost about a tenth since the war in the Gulf began in the spring, on the energy bill and the outflow of portfolio money, and traded at 56.2 to the dollar on 26 October; it recovered to 53.8 by mid-November and ended the month near 54.5, a gain of about 3%. '
      'The fall of the oil price by a fifth is the main reason for an importer of fuel and wheat, and the high local rates still pay the foreign holders of Treasury bills who came back. '
      'For sourcing the pound at 54 to 55 leaves Egyptian dollar costs where they were in the summer, a tenth cheaper than before the war; the pound remains the most exposed of the sourcing currencies to the next turn of the oil price.',
    ]},
   ]},
  {'title': 'The sourcing currencies', 'short': 'Sourcing',
   'lead': 'Managed rates, small moves: the currencies of the sourcing countries over twelve months, and the dong at a record.',
   'text': [
    'None of the first-wave currencies is a market in the sense of the table above. The State Bank of Pakistan holds the rupee in a narrow band and buys the dollars that remittances and the IMF bring; Bangladesh Bank lets the taka find its level on a market it supplies, and buys dollars to rebuild reserves; '
    'the Central Bank of Kenya has bought dollars into reserves at 130 shillings for two years; the lempira slides along the band of the Banco Central de Honduras through its daily auction; Cambodia is dollarised and the riel matters little to a factory. '
    'The twelve-month moves in the table are accordingly small, and the real cost of each country moves with its inflation, which the country reports follow.',
    'The dong is the one to watch among the next wave. The State Bank of Vietnam set its reference rate at a record 25,679 to the dollar on 25 November, while the banks sold dollars at 25,970, hardly changed from the 25,890 of early November, when the dollar at the banks was at an eighteen-month low; '
    'the unofficial exchange points quoted 26,490, two per cent above the banks. A central rate that creeps to a record while the banks hold their price and the street trades above them is the pattern of a dollar shortage managed by rationing, and the premium is the figure to follow. '
    'The lira has lost 15% against the dollar in the year on its managed crawl, to 50.8 per dollar, with the policy rate at 36% and a decision due on 10 December; the yuan is about 5% stronger than in January. '
    'The second chart follows the five currencies of the next wave of country reports: the rupiah, the dong, the Sri Lankan rupee, the cordoba and the Egyptian pound.',
   ],
   'blocks': [
    ('fxtable', {'group': 'sourcing', 'sort': 'y1', 'title': 'The sourcing currencies, by the move of twelve months, losers first'}),
    ('fxchart', {'codes': 'BDT,PKR,KES,KHR,HNL', 'months': 12, 'index': 1, 'title': 'The first-wave currencies, twelve months', 'unit': 'value against the US dollar, index = 100 twelve months ago; a fall is a weaker currency', 'decimals': 1}),
    ('fxchart', {'codes': 'IDR,VND,LKR,NIO,EGP', 'months': 12, 'index': 1, 'title': 'The next wave, twelve months', 'unit': 'value against the US dollar, index = 100 twelve months ago; a fall is a weaker currency', 'decimals': 1}),
   ]},
  {'title': 'What to watch', 'short': 'Ahead',
   'lead': 'The Fed on 9 December, the Bank of Japan on 18 December, Turkey on 10 December, Colombia\'s budget vote, the MSCI consultation to June.',
   'risks': [
    {'level': 'high', 'title': 'The Fed on 9 December', 'horizon': '9 December',
     'text': 'The rise is priced; the guidance is not. A path to 4.7% by September 2027 keeps the dollar bid and the carry currencies under pressure into the first quarter; a signal that the September rise and the December one are enough would turn the month\'s losers. The Bank of Japan follows on 18 December with the yen at 159 and the 160 line behind it.',
     'watch': 'The statement and the projections of 9 December; the payrolls of 4 December; the yen against 160.'},
    {'level': 'high', 'title': 'Indonesia: the rupiah and MSCI', 'horizon': 'to June 2027',
     'text': 'The consultation runs to 30 April and the decision is due by 30 June 2027, with an interim update possible before. Bank Indonesia\'s 2027 range of 17,800 to 18,200 assumes no exit; an exclusion would mean a further leg down and a central bank that has already used four rate rises. For a buyer the rupiah at 18,000 is a cheaper dollar wage and a dearer imported input; the risk is disorder, not level.',
     'watch': 'Bank Indonesia\'s December decision; the reserves of November, published in early December; MSCI\'s interim notes; the foreign flows into bonds and out of equities.'},
    {'level': 'medium', 'title': 'Colombia\'s budget vote', 'horizon': 'December',
     'text': 'Congress votes on the austerity package in December. A package passed close to the proposal and an IMF agreement would recover a part of November\'s loss; a watered-down compromise would extend it. The peso at 3,500 is back where it was in the spring.',
     'watch': 'The vote in Congress; the IMF mission; the oil price.'},
    {'level': 'medium', 'title': 'Oil and the Gulf', 'horizon': 'the winter',
     'text': 'Brent at 95 dollars after a fall of a fifth, Gulf exports back at 15 million barrels a day, attacks continuing, no OPEC+ agreement for 2027 and a forecast surplus next year: the direction favours the importers among the sourcing countries, Pakistan, Bangladesh, Egypt, Kenya and Sri Lanka, whose reserves and currencies carried the oil bill of 2026. A new closure of the strait reverses it in a week.',
     'watch': 'Brent against 100 dollars; the tanker incidents; the OPEC+ meeting on 2027.'},
    {'level': 'low', 'title': 'The sourcing currencies: a policy, not a market', 'horizon': 'months',
     'text': 'The taka, the rupee, the shilling, the lempira and the riel will move when their central banks decide, with reserves as the constraint; cheaper oil loosens it. The lira\'s crawl and the rate decision of 10 December, and the dong\'s parallel premium, are the two sourcing currencies with a market signal to read.',
     'watch': 'The monthly reserves of the five central banks; Turkey on 10 December; the gap between the dong at the banks and on the street.'},
   ]},
 ],
 'method': [
  'The market data are loaded every morning from Open Exchange Rates (the rates per US dollar), the European Central Bank (the reference rates behind the dollar index) and FRED (the Fed funds target, the Treasury yields, the VIX); the tiles, tables and charts show the latest date loaded.',
  'A move is the change of the currency\'s value against the dollar over the period, the inverse of its rate: positive means the currency strengthened, as the press and the central banks quote it. The year to date is measured from the last rate of the previous year; the range of the year is that of the last twelve months. The chart of one currency shows its rate per dollar on an inverted axis, so that the line falls when the currency weakens; a chart of several currencies rebases their values to 100.',
  'The dollar index follows the ICE formula (euro, yen, pound, Canadian dollar, Swedish krona, Swiss franc) on the ECB daily reference rates, so its level differs slightly from the exchange-traded index; the Fed\'s broad index is the trade-weighted one.',
  'The text is the edition of the date shown and is written by hand from the research of the month; Monitoring and Integrating readers see the figures of the day with it, Context readers the figures of the edition.',
 ],
 'sources': [
  'Open Exchange Rates: daily rates per US dollar of the forty currencies. European Central Bank: reference rates of the euro, the yen, the pound, the Canadian dollar, the Swedish krona and the Swiss franc, from which the dollar index is computed with the ICE formula. FRED (Federal Reserve Bank of St. Louis): Fed funds target, 2 and 10-year Treasury yields, VIX, the Fed\'s broad dollar index.',
  'Federal Reserve: statements of 16 September and 28 October 2026; CME FedWatch for the probabilities. MSCI: consultation on the reclassification of Indonesia, 15 October 2026. Bank Indonesia: statements of 18 and 26 November 2026. Banco de la Republica: the TRM. South African Reserve Bank: decision of 19 November 2026. State Bank of Vietnam: the daily reference rate. Central Bank of Egypt and the banks\' quoted rates.',
  'Press of the month: Reuters, Bloomberg, Jakarta Globe, The Rio Times, BusinessTech, Vietnam News, Iran International for the oil market.',
  'Moves of currencies are changes of value against the dollar: positive means stronger. Yields and the Fed target are in points.',
 ],
}
