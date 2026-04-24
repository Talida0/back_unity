const adminAuth = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ message: 'Non autorisé' });
    }
    
    if (req.user.role !== 'admin' && req.user.role !== 'personnel') {
        return res.status(403).json({ message: 'Accès refusé. Privilèges administrateur requis.' });
    }
    
    next();
};

module.exports = { adminAuth };
