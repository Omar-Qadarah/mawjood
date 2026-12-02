import axios from 'axios';

export default axios.create({
    headers: { Accept: 'application/json' },
    transformResponse: [body => {
        try {
            return JSON.parse(body);
        } catch {
            return null;
        }
    }],
});
