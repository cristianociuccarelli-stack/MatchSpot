// middleware/auth.js
// Middleware di autenticazione/autorizzazione basato su JWT.
// Il token viene rilasciato al login e va inviato dal frontend nell'header
// "Authorization: Bearer <token>".

const jwt = require('jsonwebtoken');

function autentica(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ errore: 'Token mancante' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.utente = payload; // { id, ruolo, nome, mustChangePassword }
    next();
  } catch (err) {
    return res.status(401).json({ errore: 'Token non valido o scaduto' });
  }
}

// Ritorna un middleware che verifica che l'utente abbia uno dei ruoli ammessi
function richiedeRuolo(...ruoliAmmessi) {
  return (req, res, next) => {
    if (!req.utente || !ruoliAmmessi.includes(req.utente.ruolo)) {
      return res.status(403).json({ errore: 'Permessi insufficienti' });
    }
    next();
  };
}

module.exports = { autentica, richiedeRuolo };
