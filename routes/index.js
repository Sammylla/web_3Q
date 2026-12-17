var express = require('express');
var router = express.Router();
var createError = require('http-errors');
var { PrismaClient } = require('@prisma/client');
var prisma = new PrismaClient();

/* 質問一覧 */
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

    await prisma.answer.deleteMany({ where: { questionId: id } });
    await prisma.question.delete({ where: { id: id } });
    res.redirect('/');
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

    await prisma.answer.delete({ where: { id: id } });
    res.redirect('/detail?id=' + answer.questionId);
  } catch (error) {
    next(error);
  }
});

/* 質問編集フォーム */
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

/* 質問の内容を更新 */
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

    res.render('detail', { question: question, answers: answers });
  } catch (error) {
    next(error);
  }
});

router.post('/search', async function(req, res, next) {
  const keyword = (req.body.keyword || '').trim();
  const category = req.body.category || '';
  const categories = ['CLASS', 'EXTRACURRICULAR', 'OTHER'];

  if (category && !categories.includes(category)) {
    return res.status(400).send('カテゴリの指定が正しくありません');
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

  try {
    const questions = await prisma.question.findMany({
      where: where,
      orderBy: { createdAt: 'desc' },
    });

    res.render('search', {
      questions: questions,
      keyword: keyword,
      category: category,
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
      select: { id: true },
    });
    if (!question) {
      return next(createError(404, '質問が見つかりません'));
    }

    await prisma.answer.create({
      data: {
        author: author,
        content: content,
        questionId: questionId,
        authorId: req.session.userId || null,
      },
    });
    res.redirect('/detail?id=' + questionId);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
