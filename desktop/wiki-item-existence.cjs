'use strict';

const identityModule = import('../app/wiki-identity.js');

class DiscoveryCatalog {
    constructor({getPack} = {}) {
        this.getPack = getPack;
        this.pack = null;
        this.resolver = null;
        this.generation = 0;
        this.disposed = false;
    }

    async check(value) {
        const {kind = 'item', name} = value || {};
        const generation = this.generation;
        const unknown = {status:'unknown', source:'dataset'};
        if (this.disposed || !['item', 'npc'].includes(kind) || typeof name !== 'string' ||
            !name.trim() || name.length > 240 || /[\u0000-\u001f\u007f|#\[\]{}<>]/.test(name) ||
            /^[a-z][a-z0-9+.-]*:\/\//i.test(name.trim()) ||
            /^(?:talk|user|user talk|file|image|template|category|mediawiki|special|help|project):/i.test(name.trim())) return unknown;

        try {
            const [identity, pack] = await Promise.all([identityModule, this.getPack()]);
            if (!pack || this.disposed || generation !== this.generation) return unknown;
            if (pack !== this.pack) {
                this.resolver = identity.createWikiResolver(pack);
                this.pack = pack;
            }
            const match = this.resolver.resolve(kind, name);
            if (['present', 'ambiguous'].includes(match.membership)) {
                return {status:'present', source:'dataset', title:match.canonicalTitle || name};
            }
            if (match.membership === 'missing') {
                return {status:'candidate', source:'dataset', title:match.name};
            }
        } catch { /* An unreadable catalog cannot establish a candidate. */ }
        return unknown;
    }

    clear() {
        this.generation++;
    }

    dispose() {
        this.disposed = true;
        this.clear();
        this.pack = null;
        this.resolver = null;
    }
}

module.exports = {DiscoveryCatalog};
