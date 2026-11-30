"""EmergingData thematic report spec: the currencies, November 2026 edition. First draft of 30 November 2026, written from
the five country reports of the month and the figures of the day; the editor rewrites the text on the site."""
SPEC = {
 'kind': 'theme',
 'theme': 'currencies',
 'countries': ['PAK', 'BGD', 'KEN', 'HND', 'KHM'],
 'name': 'The currencies',
 'slug': 'currencies',
 'sub': 'Five currencies against one dollar: what the exchange rates do to sourcing costs',
 'meta': 'Edition of 30 November 2026. Series to {series}, scores of 1 November in the country reports.',
 'overview': {
  'date': '30 November 2026',
  'standfirst': 'Four of the five currencies of apparel sourcing have stood still against the dollar for a year, and all five have become dearer in real terms. '
                'The Pakistani rupee is 1.5% stronger than a year ago, the taka, the shilling and the riel within 1.3% of where they were, the lempira 2.6% weaker on its managed band. '
                'With inflation between 4.8% and 10% against 3% in the United States, local costs in dollars have risen 8% in Pakistan, 4% in Bangladesh, 3.6% in Kenya, about 1% in Honduras and half a per cent in Cambodia over twelve months. '
                'The currency has stopped paying for the wage rises.',
  'paras': [
   (None, [
    'The five central banks held their currencies through November. The State Bank of Pakistan kept its policy rate at 12% and the rupee at 276.6 to the dollar, with reserves at USD 31.1 billion in October after remittances of USD 3.9 billion in the month; '
    'Bangladesh Bank left the taka near 124 on the market rate it has let find its level since May 2025, with reserves of USD 31.6 billion and remittances of USD 2.8 billion in September; '
    'the Central Bank of Kenya held its rate at 8.75% and the shilling at 129.96, where it has stood for two years, with reserves of USD 14.7 billion; '
    'the Banco Central de Honduras let the lempira slip to 26.91 on its daily auction, and the National Bank of Cambodia kept the riel at 4,073, inside the band of twenty years.',
    'The rates to watch in December are two: the Monetary Policy Committee of Kenya on 8 December, with inflation at 7.3% against a ceiling of 7.5%, and the garment wage award of Bangladesh, which will raise dollar costs in one step on a taka that no longer moves.',
   ]),
   ('The year', [
    'Over twelve months the nominal moves are small: the rupee gained 1.5%, the shilling lost 0.5%, the taka 1%, the riel 1.3% and the lempira 2.6%. '
    'The real moves are not. Corrected for the inflation differential with the United States, local costs in dollars rose 8.0% in Pakistan, where inflation ran at 10%, 4.0% in Bangladesh at 8.3%, 3.6% in Kenya at 7.3%, 0.8% in Honduras at 6.5% and 0.5% in Cambodia at 4.8%. '
    'The garment minimum wage in dollars moved with them: USD 144 in Pakistan, 102 in Bangladesh, 139 in Kenya, 481 in Honduras and 212 in Cambodia, the last two set or scaled in dollars.',
    'Three years ago the picture was the opposite. The rupee fell from 160 in 2021 to 298 in 2023 and the shilling from 123 to 160 in the same slide; the taka has lost 45% since before the 2022 crisis. '
    'Those depreciations paid for the wage rises of the period in dollar terms. Since then the rupee has recovered 7% and the shilling 19% in nominal terms, and over three years local costs in dollars are 18% dearer in Pakistan and Kenya, 5% in Bangladesh, unchanged in Cambodia and 3% cheaper in Honduras, the one country whose band still slides faster than its inflation differential.',
   ]),
   ('How the rates are set', [
    'None of the five is a free float in practice. The State Bank of Pakistan buys the dollars that remittances and the IMF bring and holds the rupee in a narrow band. '
    'Bangladesh Bank has run a crawling peg since 2024 and a market rate since May 2025, buying dollars to rebuild reserves. '
    'The Central Bank of Kenya has bought dollars into reserves at 130 since the Eurobond buyback of early 2024 ended the slide. '
    'The Banco Central de Honduras manages a crawling band through a daily dollar auction, with the interbank market due to return from early 2027. '
    'Cambodia is dollarised: wages, prices, rents and most credit are in dollars, and the riel matters little to a factory.',
    'The practical consequence is that the exchange rate of a sourcing country is a policy decision taken in its central bank, with reserves as the constraint, and that the risk is a change of policy rather than a market move: a return of depreciation where the oil bill of the war in the Gulf weighs on the balance of payments, in Pakistan and Bangladesh first, or where an election shakes confidence, in Kenya in August 2027.',
   ]),
   ('What it does to costs', [
    'For a supplier the currency decides two things at once. A weaker currency raises the local cost of cotton, yarn, fuel and spare parts, all imported and paid in dollars, in the currency of the payroll; a stable currency with high inflation raises the dollar value of wages, power and local overheads year after year. '
    'The year 2026 has been of the second kind everywhere but Honduras: dollar costs rose by the inflation differential, with no relief from the exchange rate, and the exporters of Pakistan and Bangladesh say so.',
    'For a buyer the reading is the reverse of the headline. The countries whose currencies look safest, Pakistan and Kenya with their stable rates and rebuilt reserves, are those whose costs in dollars rise fastest; the two whose currencies move by design, Honduras on its band and Cambodia on the dollar, have the most predictable cost base. '
    'The benchmark table of each country report carries the real move of the month; this report follows the five together.',
   ]),
  ],
  'byline': 'Sources: the five central banks, the national statistics offices, the IMF, EmergingTextiles.com for the wages; series to the dates shown in the table. US inflation taken at 3% a year, as in the scores.',
 },
 'sections': [
  {'title': 'The five currencies', 'short': 'The month',
   'lead': 'Nominal stability, real appreciation: the five currencies of the month in one table and three charts.',
   'text': [
    'The table gives the rate of each currency to the dollar, its nominal and real moves over twelve months, the inflation and policy rate behind them, the reserves that defend the rate and the garment wage in dollars. '
    'The first chart rebases the real exchange rates to 100 three years ago: a falling line means local costs becoming dearer in dollars. '
    'The second does the same for the nominal rates, where a rising line is a depreciation; the third shows the inflation rates that separate the two.',
   ],
   'blocks': [
    ('table', {}),
    ('chart', {'code': 'FX_REAL', 'index': 1, 'months': 36, 'title': 'Real exchange rates, three years', 'unit': 'index = 100 three years ago, local currency per dollar corrected for the inflation differential with the US; a fall means local costs dearer in dollars', 'decimals': 0}),
    ('chart', {'code': 'FX_USD', 'index': 1, 'months': 36, 'title': 'Nominal exchange rates, three years', 'unit': 'index = 100 three years ago, local currency per dollar; a rise is a depreciation', 'decimals': 0}),
    ('chart', {'code': 'INF_CPI', 'months': 36, 'title': 'Inflation, three years', 'unit': 'consumer prices, % year on year', 'decimals': 1, 'tick': 0}),
   ]},
  {'title': 'Country by country', 'short': 'Countries',
   'lead': 'From the largest real appreciation to the smallest: Pakistan, Bangladesh, Kenya, Honduras, Cambodia.',
   'countries': [
    {'iso': 'PAK', 'rate': '276.6', 'rate_note': 'PKR per USD, 13 Nov 2026', 'text': [
      'The rupee is 1.5% stronger than a year ago and 7% stronger than the low of 2023, held in a narrow band by the State Bank, which buys the dollars that remittances of USD 3.9 billion a month and the IMF bring.',
      'With inflation at 10% the real appreciation is 8% over twelve months, the largest of the five, and 18% over three years; the federal minimum wage of PKR 40,000 is USD 144.',
      'The strong rupee cuts the rupee cost of imported cotton, oil and machinery, which is the policy\'s purpose, and raises the dollar cost of wages, gas and power, which the exporters complain of; a resumption of depreciation, which the oil bill could force, would reverse both.']},
    {'iso': 'BGD', 'rate': '124.3', 'rate_note': 'BDT per USD, mid-November 2026 (Bangladesh Bank)', 'text': [
      'The taka is at about 124 to the dollar, 1% weaker than a year ago and 45% weaker than before the 2022 crisis, on a market rate that Bangladesh Bank has let find its level since May 2025 while it buys dollars to rebuild reserves, now USD 31.6 billion.',
      'With inflation at 8.3% local costs are 4% dearer in dollars than a year ago; the garment minimum wage of Tk 12,500 is USD 102, and the award under revision, against a demand of Tk 30,000, will raise it in one step.',
      'The stability of 2026 has turned the currency from a relief into a cost; a further slide, which the import bill makes possible, would reverse it.']},
    {'iso': 'KEN', 'rate': '129.96', 'rate_note': 'KES per USD, 12 Nov 2026 (CBK)', 'text': [
      'The shilling has stood at 130 since early 2024, when the Eurobond buyback ended the slide from 123 to 160, and the central bank has bought dollars into reserves at that level for two years, USD 14.7 billion in September.',
      'The nominal rate is unchanged over twelve months and the real rate has moved by the inflation differential: 3.6% dearer in dollars in a year, 18% in three; the 12% wage rise of May took the minimum wage to USD 139 without help from the currency.',
      'The risk runs the other way, a return of the 2023 slide if the budget or the election of August 2027 shakes confidence, which would cut dollar costs and raise the shilling price of every import at once.']},
    {'iso': 'HND', 'rate': '26.91', 'rate_note': 'HNL per USD, 20 Nov 2026 (BCH reference)', 'text': [
      'The lempira is 2.6% weaker than a year ago on the band the central bank manages through a daily dollar auction, and the slide has slowed to about 2% a year from 4% in 2025.',
      'With inflation at 6.5% the depreciation no longer quite covers the differential: local costs are about 1% dearer in dollars over twelve months, after three years in which the band kept them 3% cheaper; the maquila wage of HNL 12,930 is USD 481, 5% more than a year ago.',
      'The point is the design of the band: dollar costs follow the wage agreements and the tariff orders, not the currency. The risk is the change of mechanism, with the return of the interbank market from early 2027.']},
    {'iso': 'KHM', 'rate': '4,073', 'rate_note': 'KHR per USD, Oct 2026; dollarised economy', 'text': [
      'The riel is at 4,073 to the dollar, 1.3% weaker than a year ago and inside the band the National Bank has kept for twenty years; it matters little, because wages, prices, rents and most credit are in dollars.',
      'The real move is the inflation differential alone: with inflation at 4.8%, local costs are about half a per cent dearer in dollars than a year ago, and the minimum wage, set in dollars at USD 212, rises 1% in January.',
      'The dollar removes both currency effects that Bangladesh or Pakistan carry: no relief from a depreciation, no squeeze from an appreciation. The exchange risk sits with the Cambodian banks and their dollar liquidity rather than with the factory.']},
   ]},
  {'title': 'What to watch', 'short': 'Ahead',
   'lead': 'Four dates and one bill decide whether 2027 is another year of real appreciation.',
   'text': [
    'The oil bill of the war in the Gulf is the common factor: it widens the import bill of Pakistan, Bangladesh and Kenya, all net importers of fuel, and it is the one force that could make their central banks let the currencies go again. '
    'The IMF is the other: Pakistan under programme, Kenya without one before its election, Cambodia with an Article IV concluded in September.',
   ],
   'risks': [
    {'level': 'high', 'title': 'A return of depreciation in Pakistan and Bangladesh', 'horizon': 'to mid-2027',
     'text': 'Both currencies are held by central banks buying dollars against an oil bill that has doubled; a widening of the current account would end the stability that has made dollar costs rise. For a buyer, cheaper dollar costs and a supplier squeezed on imported inputs.',
     'watch': 'The monthly reserves of the State Bank and Bangladesh Bank, the remittance figures, the IMF reviews.'},
    {'level': 'medium', 'title': 'The shilling into the election year', 'horizon': 'to August 2027',
     'text': 'Two years at 130 with reserves rebuilt; the budget of June 2027 and the campaign are the test. A slide would cut Kenyan dollar costs after three years of real appreciation.',
     'watch': 'The MPC of 8 December, the IMF mission, the weekly reserves.'},
    {'level': 'medium', 'title': 'The lempira after the band', 'horizon': 'from early 2027',
     'text': 'The return of the interbank market hands part of the price to the banks; the governor says the rate will depend on supply and demand. The predictable 2% a year could become either side of it.',
     'watch': 'The decrees of the central bank on the new mechanism, the monthly auction results.'},
    {'level': 'low', 'title': 'The taka wage award', 'horizon': 'December 2026',
     'text': 'A rise of the garment minimum wage from Tk 12,500 towards the demand of Tk 30,000 lands in full on dollar costs while the taka stands still; the size of the award is the number of the month for Bangladesh.',
     'watch': 'The wage board\'s announcement, the taka after it.'},
   ]},
 ],
 'sources': [
  'State Bank of Pakistan, Bangladesh Bank, Central Bank of Kenya, Banco Central de Honduras, National Bank of Cambodia: exchange rates, policy rates, reserves, remittances.',
  'Pakistan Bureau of Statistics, Bangladesh Bureau of Statistics, Kenya National Bureau of Statistics, Instituto Nacional de Estadistica (Honduras), National Institute of Statistics (Cambodia) and the IMF: consumer prices.',
  'EmergingTextiles.com: garment minimum wages and their dollar conversion at the rate of the month.',
  'The real exchange rate is the nominal rate corrected for the inflation differential with the United States, US inflation taken at 3% a year, as in the scores.',
 ],
}
