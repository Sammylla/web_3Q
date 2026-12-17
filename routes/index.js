var express = require('express');
var router = express.Router();
var createError = require('http-errors');
var { PrismaClient } = require('@prisma/client');
var prisma = new PrismaClient();

router.get('/', async function(req, res, next) {
  try {
    const questions = await prisma.question.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.render('index', {
      title: '3Q Q&A',
      questions: questions,
      keyword: '',
      username: req.session.username || null,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/create-question',async function(req,res,next){
  const { title, author, content ,category } = req.body;
  if (!title?.trim() || !author || !content?.trim() || !['CLASS', 'EXTRACURRICULAR', 'OTHER'].includes(category)) {
    return res.status(400).send('項目を全て入力してください');
  }

  try {
    await prisma.question.create({
      data: {
        title: title,
        author: author,
        content: content,
        category: category,
        authorId: req.session.userId || null,
      },
    });
    res.redirect('/');
  } catch (error) {
    next(error);
  }
});

router.post('/delete-question', async function(req, res, next) {
  const id = Number(req.body.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return next(createError(404, '質問が見つかりません'));
  }

  try {
    const question = await prisma.question.findUnique({ where: { id: id } });
    if (!question) {
      return next(createError(404, '質問が見つかりません'));
    }
    if (!req.session.userId || question.authorId !== req.session.userId) {
      return res.status(403).send('自分の質問だけ削除できます');
    }

    const questionAnswers = await prisma.answer.findMany({
      where: { questionId: id },
      select: { id: true },
    });
    await prisma.like.deleteMany({
      where: { answerId: { in: questionAnswers.map(function(answer) { return answer.id; }) } },
    });
    await prisma.notification.deleteMany({ where: { questionId: id } });
    await prisma.answer.deleteMany({ where: { questionId: id } });
    await prisma.question.delete({ where: { id: id } });
    res.redirect('/');
  } catch (error) {
    next(error);
  }
});

router.post('/toggle-solved', async function(req, res, next) {
  const id = Number(req.body.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return next(createError(404, '質問が見つかりません'));
  }

  try {
    const question = await prisma.question.findUnique({ where: { id: id } });
    if (!question) {
      return next(createError(404, '質問が見つかりません'));
    }
    if (!req.session.userId || question.authorId !== req.session.userId) {
      return res.status(403).send('自分の質問だけ解決状態を変更できます');
    }

    await prisma.question.update({
      where: { id: id },
      data: { isSolved: !question.isSolved },
    });
    res.redirect('/detail?id=' + id);
  } catch (error) {
    next(error);
  }
});

router.post('/delete-answer', async function(req, res, next) {
  const id = Number(req.body.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return next(createError(404, '回答が見つかりません'));
  }

  try {
    const answer = await prisma.answer.findUnique({ where: { id: id } });
    if (!answer) {
      return next(createError(404, '回答が見つかりません'));
    }
    if (!req.session.userId || answer.authorId !== req.session.userId) {
      return res.status(403).send('自分の回答だけ削除できます');
    }

    await prisma.like.deleteMany({ where: { answerId: id } });
    await prisma.notification.deleteMany({ where: { answerId: id } });
    await prisma.answer.delete({ where: { id: id } });
    res.redirect('/detail?id=' + answer.questionId);
  } catch (error) {
    next(error);
  }
});

router.post('/select-best-answer', async function(req, res, next) {
  const answerId = Number(req.body.answerId);
  if (!Number.isSafeInteger(answerId) || answerId < 1) {
    return next(createError(404, '回答が見つかりません'));
  }

  try {
    const answer = await prisma.answer.findUnique({ where: { id: answerId } });
    if (!answer) {
      return next(createError(404, '回答が見つかりません'));
    }

    const question = await prisma.question.findUnique({
      where: { id: answer.questionId },
    });
    if (!question) {
      return next(createError(404, '質問が見つかりません'));
    }
    if (!req.session.userId || question.authorId !== req.session.userId) {
      return res.status(403).send('自分の質問のベストアンサーだけ選べます');
    }

    await prisma.answer.updateMany({
      where: { questionId: question.id },
      data: { isBest: false },
    });
    await prisma.answer.update({
      where: { id: answerId },
      data: { isBest: true },
    });

    res.redirect('/detail?id=' + question.id);
  } catch (error) {
    next(error);
  }
});

router.post('/toggle-like', async function(req, res, next) {
  const answerId = Number(req.body.answerId);
  if (!Number.isSafeInteger(answerId) || answerId < 1) {
    return next(createError(404, '回答が見つかりません'));
  }
  if (!req.session.userId) {
    return res.status(401).send('いいねするにはログインしてください');
  }

  try {
    const answer = await prisma.answer.findUnique({ where: { id: answerId } });
    if (!answer) {
      return next(createError(404, '回答が見つかりません'));
    }

    const like = await prisma.like.findFirst({
      where: { userId: req.session.userId, answerId: answerId },
    });
    if (like) {
      await prisma.like.delete({ where: { id: like.id } });
    } else {
      await prisma.like.create({
        data: { userId: req.session.userId, answerId: answerId },
      });
    }

    res.redirect('/detail?id=' + answer.questionId);
  } catch (error) {
    next(error);
  }
});

router.get('/notifications', async function(req, res, next) {
  if (!req.session.userId) {
    return res.redirect('/users/login');
  }

  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.session.userId },
      orderBy: { createdAt: 'desc' },
    });
    res.render('notifications', { notifications: notifications });
  } catch (error) {
    next(error);
  }
});

router.post('/toggle-notification', async function(req, res, next) {
  const id = Number(req.body.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return next(createError(404, '通知が見つかりません'));
  }
  if (!req.session.userId) {
    return res.redirect('/users/login');
  }

  try {
    const notification = await prisma.notification.findUnique({ where: { id: id } });
    if (!notification || notification.userId !== req.session.userId) {
      return next(createError(404, '通知が見つかりません'));
    }

    await prisma.notification.update({
      where: { id: id },
      data: { isRead: !notification.isRead },
    });
    res.redirect('/notifications');
  } catch (error) {
    next(error);
  }
});

router.get('/edit-question', async function(req, res, next) {
  const id = Number(req.query.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return next(createError(404, '質問が見つかりません'));
  }

  try {
    const question = await prisma.question.findUnique({ where: { id: id } });
    if (!question) {
      return next(createError(404, '質問が見つかりません'));
    }
    if (!req.session.userId || question.authorId !== req.session.userId) {
      return res.status(403).send('自分の質問だけ編集できます');
    }
    res.render('edit-question', { question: question, error: '' });
  } catch (error) {
    next(error);
  }
});

router.post('/update-question', async function(req, res, next) {
  const id = Number(req.body.id);
  const title = (req.body.title || '').trim();
  const content = (req.body.content || '').trim();
  const category = req.body.category;
  const categories = ['CLASS', 'EXTRACURRICULAR', 'OTHER'];

  if (!Number.isSafeInteger(id) || id < 1) {
    return next(createError(404, '質問が見つかりません'));
  }
  if (!title || !content || !categories.includes(category)) {
    return res.status(400).send('タイトル、内容、カテゴリを入力してください');
  }

  try {
    const question = await prisma.question.findUnique({ where: { id: id } });
    if (!question) {
      return next(createError(404, '質問が見つかりません'));
    }
    if (!req.session.userId || question.authorId !== req.session.userId) {
      return res.status(403).send('自分の質問だけ編集できます');
    }
    await prisma.question.update({
      where: { id: id },
      data: { title: title, content: content, category: category }
    });
    res.redirect('/detail?id=' + id);
  } catch (error) {
    next(error);
  }
});

router.get('/detail', async function(req, res, next) {
  const id = Number(req.query.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return next(createError(404, '質問が見つかりません'));
  }
  try {
    const question = await prisma.question.findUnique({ where: { id: id } });
    if (!question) {
      return next(createError(404, '質問が見つかりません'));
    }

    const answers = await prisma.answer.findMany({
      where: { questionId: id },
      orderBy: { createdAt: 'asc' },
    });

    for (const answer of answers) {
      answer.likeCount = await prisma.like.count({
        where: { answerId: answer.id },
      });
      answer.likedByUser = false;
      if (req.session.userId) {
        answer.likedByUser = Boolean(await prisma.like.findFirst({
          where: { userId: req.session.userId, answerId: answer.id },
        }));
      }
    }

    res.render('detail', { question: question, answers: answers });
  } catch (error) {
    next(error);
  }
});

router.post('/search', async function(req, res, next) {
  const keyword = (req.body.keyword || '').trim();
  const category = req.body.category || '';
  const solved = req.body.solved || '';
  const sort = req.body.sort || 'newest';
  const categories = ['CLASS', 'EXTRACURRICULAR', 'OTHER'];

  if (category && !categories.includes(category)) {
    return res.status(400).send('カテゴリの指定が正しくありません');
  }
  if (solved && !['true', 'false'].includes(solved)) {
    return res.status(400).send('解決状態の指定が正しくありません');
  }
  if (!['newest', 'answerCount'].includes(sort)) {
    return res.status(400).send('並べ替えの指定が正しくありません');
  }

  const where = {};
  if (keyword) {
    where.OR = [
      { title: { contains: keyword } },
      { content: { contains: keyword } },
    ];
  }
  if (category) {
    where.category = category;
  }
  if (solved) {
    where.isSolved = solved === 'true';
  }

  try {
    const questions = await prisma.question.findMany({
      where: where,
      orderBy: { createdAt: 'desc' },
    });

    if (sort === 'answerCount') {
      for (const question of questions) {
        question.answerCount = await prisma.answer.count({
          where: { questionId: question.id },
        });
      }
      questions.sort(function(a, b) {
        return b.answerCount - a.answerCount || b.createdAt - a.createdAt;
      });
    }

    res.render('search', {
      questions: questions,
      keyword: keyword,
      category: category,
      solved: solved,
      sort: sort,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/create-answer', async function(req,res,next){
  const questionId = Number(req.body.questionId);
  const author = (req.body.author || '').trim();
  const content = (req.body.content || '').trim();

  if (!Number.isSafeInteger(questionId) || questionId < 1) {
    return next(createError(404, '質問が見つかりません'));
  }
  if (!author || !content) {
    return res.status(400).send('回答者名と回答内容を入力してください');
  }

  try {
    const question = await prisma.question.findUnique({
      where: { id: questionId },
      select: { id: true, authorId: true },
    });
    if (!question) {
      return next(createError(404, '質問が見つかりません'));
    }

    const answer = await prisma.answer.create({
      data: {
        author: author,
        content: content,
        questionId: questionId,
        authorId: req.session.userId || null,
      },
    });
    if (question.authorId && question.authorId !== req.session.userId) {
      await prisma.notification.create({
        data: {
          userId: question.authorId,
          questionId: questionId,
          answerId: answer.id,
        },
      });
    }
    res.redirect('/detail?id=' + questionId);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
