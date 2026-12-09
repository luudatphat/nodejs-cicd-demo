const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
    res.json({ message: 'Hello CI/CD' });
});

app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

app.get('/health-v2', (req, res) => {
  res.json({
    status: 'ok',
    version: 'v2'
  });
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
}

module.exports = app;