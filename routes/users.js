var express = require('express');
var router = express.Router();
var bcrypt = require('bcryptjs');
var { PrismaClient } = require('@prisma/client');
var prisma = new PrismaClient();

router.get('/register', function(req, res) {
  res.render('register', { error: '' });
});

router.post('/register', async function(req, res, next) {
  var username = (req.body.username || '').trim();
  var password = req.body.password || '';

  if (!username || !password) {
    return res.status(400).render('register', { error: 'ユーザー名とパスワードを入力してください。' });
  }

  try {
    var oldUser = await prisma.user.findUnique({ where: { username: username } });
    if (oldUser) {
      return res.status(400).render('register', { error: 'そのユーザー名はすでに使われています。' });
    }

    var passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.create({
      data: { username: username, passwordHash: passwordHash }
    });
    res.redirect('/users/login');
  } catch (error) {
    next(error);
  }
});

router.get('/login', function(req, res) {
  res.render('login', { error: '' });
});

router.post('/login', async function(req, res, next) {
  var username = (req.body.username || '').trim();
  var password = req.body.password || '';

  try {
    var user = await prisma.user.findUnique({ where: { username: username } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(400).render('login', { error: 'ユーザー名またはパスワードが違います。' });
    }

    req.session.userId = user.id;
    req.session.username = user.username;
    res.redirect('/');
  } catch (error) {
    next(error);
  }
});

router.post('/logout', function(req, res, next) {
  req.session.destroy(function(error) {
    if (error) return next(error);
    res.clearCookie('connect.sid');
    res.redirect('/');
  });
});

module.exports = router;
