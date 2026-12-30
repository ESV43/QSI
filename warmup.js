// Questions adapted from the six slides in qu/, in timestamp order.
(() => {
  const questions = [
    {
      prompt: 'Look at Kankaria Lake in Ahmedabad from above. Which Indian bank’s logo does the island and its causeway resemble?',
      answer: 'State Bank of India (SBI). The resemblance is coincidental. The logo’s designer described a keyhole representing security.'
    },
    {
      prompt: 'After the Great Fire of London in 1666, the French king ordered wooden walls in city Y to be covered with X for fire protection. A mineral abundant around Y was mined to make X. Name X, Y and the mineral.',
      answer: 'X is plaster of Paris, Y is Paris, and the mineral is gypsum.'
    },
    {
      prompt: 'Which HTTP status code means “Unavailable For Legal Reasons”? Its number refers to a 1953 dystopian novel in which books are outlawed. The BBC also used it to describe blocked web services in Sudan.',
      answer: 'HTTP 451, a reference to Ray Bradbury’s Fahrenheit 451.'
    },
    {
      prompt: 'This series was originally called Montauk, after a town linked to conspiracy theories about secret experiments. Its creators studied the cover of Stephen King’s Firestarter and pitched the show with clips from films including E.T. and Jaws. Name the series.',
      answer: 'Stranger Things.'
    },
    {
      prompt: 'Pigs introduced to Mauritius raided the nests of dodos and ate their eggs. Which mobile game echoes this story by letting the birds fight back?',
      answer: 'Angry Birds. The birds are trying to recover eggs stolen by pigs.'
    },
    {
      prompt: 'At Palakkad’s Hemambika temple, two hands represent a goddess said to have emerged from a lake. According to local lore, which prime minister visited the shrine, and which political symbol did the hands inspire?',
      answer: 'Indira Gandhi and the open hand symbol of the Indian National Congress, according to the temple story.'
    }
  ];

  const get = id => document.getElementById(id);
  const advance = get('advance');
  const reveal = get('reveal');
  const answer = get('answer');
  let index = 0;

  function toggleAnswer(visible) {
    answer.hidden = !visible;
    answer.textContent = visible ? questions[index].answer : '';
    reveal.setAttribute('aria-expanded', String(visible));
    get('reveal-label').textContent = visible ? 'Hide answer' : 'Reveal answer';
  }

  const selectors = questions.map((_, number) => {
    const button = document.createElement('button');
    button.textContent = 'Q' + (number + 1);
    button.setAttribute('aria-label', 'Question ' + (number + 1));
    button.addEventListener('click', () => {
      if (number !== index) goToQuestion(number);
    });
    get('question-strip').append(button);
    return button;
  });

  function showQuestion() {
    const strip = get('question-strip');
    strip.style.setProperty('--step', index);
    strip.style.setProperty('--column', index % 3);
    strip.style.setProperty('--row', Math.floor(index / 3));
    selectors.forEach((button, number) => {
      button.setAttribute('aria-current', String(number === index));
    });
    toggleAnswer(false);
    get('progress').textContent = (index + 1) + ' / ' + questions.length;
    get('lake').hidden = index !== 0;
    get('question').textContent = questions[index].prompt;
    advance.textContent = index === questions.length - 1 ? 'Restart ↻' : 'Next →';
  }

  const frame = get('round-frame');
  const easing = 'cubic-bezier(.22, 1, .36, 1)';
  let resize;
  let entrance;

  // Begin each transition at the current visible height, even after a rapid tap.
  function transition(update, target, direction = 0) {
    const animate = frame.animate && window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
    const before = animate && frame.getBoundingClientRect().height;
    resize?.cancel();
    entrance?.cancel();
    update();
    if (!animate) return;

    const after = frame.getBoundingClientRect().height;
    if (before !== after) {
      resize = frame.animate([{ height: before + 'px' }, { height: after + 'px' }],
        { duration: 380, easing });
    }
    if (!target.hidden) {
      entrance = target.animate([
        { opacity: 0, transform: direction ? 'translateX(' + direction * 18 + 'px)' : 'translateY(8px)' },
        { opacity: 1, transform: 'none' }
      ], { duration: 350, easing });
    }
  }

  reveal.addEventListener('click', () => transition(() => toggleAnswer(answer.hidden), answer));

  function goToQuestion(number) {
    const direction = number > index ? 1 : -1;
    index = number;
    transition(showQuestion, get('round'), direction);
    get('question').focus({ preventScroll: true });
  }

  advance.addEventListener('click', () => goToQuestion((index + 1) % questions.length));
  showQuestion();
  document.querySelector('.warmup').hidden = false;
})();
