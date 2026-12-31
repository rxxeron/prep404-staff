const topic = (id, name, drawable, over = {}) => ({ id, code: `t${id}`, name, nameBn: null, questions: drawable, drawable, inReview: 0, ...over });
export const curriculum = [
  { id: 1, code: 'physics', name: 'Physics', chapters: [
    { id: 11, code: 'vectors', name: 'Vectors', nameBn: 'ভেক্টর', paper: 1, chapterNumber: 2, topics: [topic(101, 'Dot product', 40), topic(102, 'Cross product', 3, { inReview: 2 })] },
    { id: 12, code: 'dynamics', name: 'Dynamics', nameBn: null, paper: 1, chapterNumber: 4, topics: [topic(103, 'Friction', 60)] },
    { id: 13, code: 'heat', name: 'Heat', nameBn: null, paper: 2, chapterNumber: 1, topics: [topic(104, 'Entropy', 80), topic(105, 'Empty one', 0)] },
  ] },
  { id: 2, code: 'english', name: 'English', chapters: [{ id: 21, code: 'grammar', name: 'Grammar', nameBn: null, paper: null, chapterNumber: null, topics: [topic(201, 'Tense', 500)] }] },
];
