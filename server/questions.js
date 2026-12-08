/* Question rounds: everyone answers a question about their own secret word.
   The Undercover gets a sneaky twin of the question: same kind of answer, different angle,
   so their answer looks almost right. Questions never contain a word. */
const Q = (majority, undercover) => ({ majority, undercover });

export const QUESTION_PAIRS = [
  Q('How much does your word usually cost?', 'How much would you sell your word for?'),
  Q('What time of day is best for your word?', 'What time of day is worst for your word?'),
  Q('Where would you usually find your word?', 'Where would you least expect to find your word?'),
  Q('Which celebrity reminds you of your word?', 'Which celebrity would hate your word?'),
  Q('Which season fits your word best?', 'In which season is your word the most annoying?'),
  Q('Rate your word out of 10.', 'How scary is your word, out of 10?'),
  Q('Which animal is most like your word?', 'Which animal would be scared of your word?'),
  Q('What colour is your word?', 'What colour would your word be if it were sad?'),
  Q('How many of your word do you own?', 'How many of your word could you carry at once?'),
  Q('What sound does your word make?', 'What sound would you make if you saw your word?'),
  Q('Who would love your word as a gift?', 'Who would be upset to get your word as a gift?'),
  Q('Which emoji is your word?', "Which emoji is your word's worst enemy?"),
  Q('Which room in a house fits your word?', 'Which room should your word never be in?'),
  Q('How old is the biggest fan of your word?', 'How old should you be to use your word?'),
  Q('Give your word a movie title.', 'Give your word a horror movie title.'),
  Q('What would be a cute nickname for your word?', 'What would your grandma call your word?'),
  Q('What does your word feel like to touch?', 'What does your word feel like when it is wet?'),
  Q('Where would you take your word on holiday?', 'Where would your word never go on holiday?'),
  Q("What is your word's favourite song?", 'What song would your word hate?'),
  Q('How long does your word last?', 'How long could you live without your word?'),
  Q('What job would your word have?', 'What job would your word be terrible at?'),
  Q('Describe the smell of your word.', 'Describe the smell of your word after a week.'),
  Q('What would you do with your word on a Saturday?', 'What would you do with your word on a Monday morning?'),
  Q('Who in this room would love your word most?', 'Who in this room would be worst with your word?'),
  Q('How would you describe your word to an alien?', 'How would you describe your word to a toddler?'),
  Q('What goes perfectly with your word?', 'What should never be mixed with your word?'),
];
