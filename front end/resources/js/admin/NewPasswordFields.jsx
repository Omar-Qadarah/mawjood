import { useState } from 'react';

export function useNewPassword() {
    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const matches = confirmation !== '' && password === confirmation;
    const requirements = [
        ['At least 8 characters', Array.from(password).length >= 8],
        ['At least one uppercase letter', /\p{Lu}/u.test(password)],
        ['At least one lowercase letter', /\p{Ll}/u.test(password)],
        ['At least one number', /\p{N}/u.test(password)],
        ['At least one symbol', /[\p{P}\p{S}]/u.test(password)],
    ];

    function reset() {
        setPassword('');
        setConfirmation('');
    }

    return {
        password, confirmation, setPassword, setConfirmation, requirements, matches, reset,
        ready: matches && requirements.every(([, met]) => met),
    };
}
