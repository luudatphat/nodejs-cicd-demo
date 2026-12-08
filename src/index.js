const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;
const unusedVariable = 100;

app.get('/', (req, res) => {
    res.json({ message: 'Hello CI/CD' });
});

app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});