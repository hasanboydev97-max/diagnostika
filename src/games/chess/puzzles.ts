// Avtomatik tekshirilgan shaxmat masalalari (chess.js bilan): har birida majburiy mat bor.
// mateIn — necha yurishda mat; keys — majburiy matni saqlaydigan barcha birinchi yurishlar (UCI).
export interface ChessPuzzle { id: string; title: string; theme: string; fen: string; mateIn: 1 | 2 | 3; keys: string[] }

export const CHESS_PUZZLES: ChessPuzzle[] = [
  {
    "id": "p1",
    "title": "Orqa qator",
    "theme": "Orqa qator",
    "fen": "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "a1a8"
    ]
  },
  {
    "id": "p2",
    "title": "Ahmoq mati",
    "theme": "Debyut tuzog'i",
    "fen": "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
    "mateIn": 1,
    "keys": [
      "d8h4"
    ]
  },
  {
    "id": "p3",
    "title": "Bolalar mati",
    "theme": "Debyut tuzog'i",
    "fen": "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    "mateIn": 1,
    "keys": [
      "h5f7"
    ]
  },
  {
    "id": "p4",
    "title": "Ikki rux",
    "theme": "Rux zinapoyasi",
    "fen": "4k3/R7/8/8/8/8/8/1R4K1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "b1b8"
    ]
  },
  {
    "id": "p5",
    "title": "Qirolicha va qirol",
    "theme": "Qirolicha bilan mat",
    "fen": "7k/8/6K1/8/8/8/8/1Q6 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "b1b8"
    ]
  },
  {
    "id": "p6",
    "title": "Bo'g'ilgan mat",
    "theme": "Ot bilan mat",
    "fen": "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "g5f7"
    ]
  },
  {
    "id": "p7",
    "title": "Orqa qator (qora)",
    "theme": "Orqa qator",
    "fen": "2r3k1/8/8/8/8/8/5PPP/6K1 b - - 0 1",
    "mateIn": 1,
    "keys": [
      "c8c1"
    ]
  },
  {
    "id": "p8",
    "title": "Pastki qator",
    "theme": "Orqa qator",
    "fen": "1r4k1/5ppp/8/8/8/8/1Q3PPP/6K1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "b2b8"
    ]
  },
  {
    "id": "p9",
    "title": "Arab mati",
    "theme": "Rux va ot",
    "fen": "7k/7p/5N2/8/8/8/8/K6R w - - 0 1",
    "mateIn": 1,
    "keys": [
      "h1h7"
    ]
  },
  {
    "id": "p10",
    "title": "Anastasiya mati",
    "theme": "Rux va ot",
    "fen": "8/4Nppk/8/8/8/8/8/K3R3 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "e1h1"
    ]
  },
  {
    "id": "p11",
    "title": "Damiano mati",
    "theme": "Qirolicha va piyoda",
    "fen": "6k1/5p1p/5PpQ/8/8/8/8/6K1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "h6g7"
    ]
  },
  {
    "id": "p12",
    "title": "Epolet mati",
    "theme": "Qirolicha bilan mat",
    "fen": "3rkr2/8/8/8/8/8/Q7/6K1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "a2e6"
    ]
  },
  {
    "id": "p13",
    "title": "Fil va qirolicha",
    "theme": "Himoyalangan qirolicha",
    "fen": "5rk1/5ppp/8/8/8/3B4/8/6KQ w - - 0 1",
    "mateIn": 1,
    "keys": [
      "h1h7"
    ]
  },
  {
    "id": "p14",
    "title": "Fil himoyasida",
    "theme": "Himoyalangan qirolicha",
    "fen": "6k1/5ppp/8/8/8/5b1q/6PP/6K1 b - - 0 1",
    "mateIn": 1,
    "keys": [
      "h3g2"
    ]
  },
  {
    "id": "p15",
    "title": "Pastki qator (qora)",
    "theme": "Orqa qator",
    "fen": "6k1/5ppp/8/8/8/8/q4PPP/1R4K1 b - - 0 1",
    "mateIn": 1,
    "keys": [
      "a2b1"
    ]
  },
  {
    "id": "p16",
    "title": "Rux va ot",
    "theme": "Rux va ot",
    "fen": "5k2/8/5K2/8/8/8/8/R5N1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "a1a8"
    ]
  },
  {
    "id": "p17",
    "title": "Qirolicha shohi",
    "theme": "Qirolicha bilan mat",
    "fen": "3k4/8/3K4/8/8/8/8/7Q w - - 0 1",
    "mateIn": 1,
    "keys": [
      "h1a8",
      "h1h8"
    ]
  },
  {
    "id": "p18",
    "title": "Ikki rux (qora)",
    "theme": "Rux zinapoyasi",
    "fen": "6k1/8/8/8/8/8/rr6/7K b - - 0 1",
    "mateIn": 1,
    "keys": [
      "a2a1",
      "b2b1"
    ]
  },
  {
    "id": "p19",
    "title": "Qirolicha va ot",
    "theme": "Qirolicha va ot",
    "fen": "6k1/5ppp/8/6N1/8/8/8/3Q2K1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "d1d8"
    ]
  },
  {
    "id": "p20",
    "title": "Piyoda ko'tarilishi",
    "theme": "Piyoda farzinlikka",
    "fen": "7k/4P3/6K1/8/8/8/8/8 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "e7e8r",
      "e7e8q"
    ]
  },
  {
    "id": "p21",
    "title": "Qirolicha va rux",
    "theme": "Orqa qator",
    "fen": "6k1/5ppp/8/8/8/8/5PPP/3QR1K1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "d1d8",
      "e1e8"
    ]
  },
  {
    "id": "p22",
    "title": "Ot himoyasida",
    "theme": "Qirolicha va ot",
    "fen": "r5rk/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1",
    "mateIn": 1,
    "keys": [
      "h6f7"
    ]
  },
  {
    "id": "p23",
    "title": "Rux zinapoyasi",
    "theme": "Rux zinapoyasi",
    "fen": "7k/8/8/8/8/8/R7/1R4K1 w - - 0 1",
    "mateIn": 2,
    "keys": [
      "a2a7",
      "b1b7"
    ]
  },
  {
    "id": "p24",
    "title": "Qirol va rux",
    "theme": "Rux bilan mat",
    "fen": "k7/8/2K5/8/8/8/8/7R w - - 0 1",
    "mateIn": 2,
    "keys": [
      "c6c7",
      "c6b6"
    ]
  },
  {
    "id": "p25",
    "title": "Legal mati",
    "theme": "Debyut tuzog'i",
    "fen": "r2qkbnr/ppp2ppp/2np4/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6",
    "mateIn": 2,
    "keys": [
      "c4f7"
    ]
  },
  {
    "id": "p26",
    "title": "Jim yurish",
    "theme": "Shohsiz kuchli yurish",
    "fen": "8/5k2/8/4QK2/2R5/8/8/8 w - - 0 1",
    "mateIn": 2,
    "keys": [
      "c4c7"
    ]
  },
  {
    "id": "p27",
    "title": "Fil to'ri",
    "theme": "Fil va rux",
    "fen": "1k6/p2R4/6K1/8/8/8/4B3/8 w - - 0 1",
    "mateIn": 2,
    "keys": [
      "e2a6"
    ]
  },
  {
    "id": "p28",
    "title": "Rux almashinuvi",
    "theme": "Rux va qirolicha",
    "fen": "k7/1r6/2R5/8/K2Q4/8/8/8 w - - 0 1",
    "mateIn": 2,
    "keys": [
      "c6a6"
    ]
  },
  {
    "id": "p29",
    "title": "Qirolicha manevri",
    "theme": "Qirolicha va fil",
    "fen": "k7/pp6/Q7/4B3/8/8/8/2K5 w - - 0 1",
    "mateIn": 2,
    "keys": [
      "a6d6"
    ]
  },
  {
    "id": "p30",
    "title": "Uzoq diagonal",
    "theme": "Qirolicha manevri",
    "fen": "2k5/3p4/3P2Q1/8/2K5/8/8/8 w - - 0 1",
    "mateIn": 2,
    "keys": [
      "g6b1"
    ]
  },
  {
    "id": "p31",
    "title": "Rux shohi",
    "theme": "Rux va qirolicha",
    "fen": "8/6k1/1R3p2/5Q2/8/8/8/1K6 w - - 0 1",
    "mateIn": 2,
    "keys": [
      "b6b7"
    ]
  },
  {
    "id": "p32",
    "title": "Shoh yordamida",
    "theme": "Shoh hujumda",
    "fen": "8/7k/4K1pp/8/5B2/8/8/Q7 w - - 0 1",
    "mateIn": 2,
    "keys": [
      "e6f7"
    ]
  },
  {
    "id": "p33",
    "title": "Ikki fil",
    "theme": "Ikki fil",
    "fen": "6k1/8/6K1/8/8/8/2BB4/8 w - - 0 1",
    "mateIn": 3,
    "keys": [
      "d2h6"
    ]
  },
  {
    "id": "p34",
    "title": "Qirolicha qurbonligi",
    "theme": "Qurbonlik",
    "fen": "6rk/6pp/8/8/8/8/1B3PPP/3Q2K1 w - - 0 1",
    "mateIn": 3,
    "keys": [
      "d1g4"
    ]
  },
  {
    "id": "p35",
    "title": "Diagonal mat",
    "theme": "Qirolicha va fil",
    "fen": "7k/6pp/8/8/8/8/1B6/1Q4K1 w - - 0 1",
    "mateIn": 3,
    "keys": [
      "b1a2",
      "b1e4",
      "b1f5",
      "b1e1"
    ]
  }
];
