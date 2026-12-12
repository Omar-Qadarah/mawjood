const questions = [
    ['كيف أتأكد من اختيار العبوة الصحيحة؟', 'How do I check the pack?',
        'طابق اسم الدواء والتركيز وعدد الوحدات في العبوة مع ما تبحث عنه. تظهر هذه التفاصيل بجوار اسم كل دواء في نتائج البحث.',
        'Match the medicine name, strength and pack size to the pack you are looking for. These details appear beside each medicine in the results.'],
    ['متى أذهب إلى الصيدلية؟', 'When should I go to the pharmacy?',
        'بعد تأكيد الصيدلية للحجز. راجع الموعد النهائي للاستلام في تفاصيل الحجز.',
        'Go after the pharmacy confirms your reservation. Check the pickup deadline in its details.'],
    ['ماذا أحضر معي؟', 'What should I bring?',
        'أحضر رمز الاستلام، والوصفة أو الهوية إذا طلبتهما الصيدلية.',
        'Bring your pickup code, plus your prescription or ID if the pharmacy asks for either.'],
];

export default function CustomerHomePickupGuide({ language }) {
    const index = Number(language === 'en');
    return <section id="home-pickup" className="reference-pickup-guide" aria-labelledby="home-pickup-title">
        <div><h2 id="home-pickup-title">{index ? 'Before you go to the pharmacy' : 'قبل الذهاب إلى الصيدلية'}</h2>
            <p>{index ? 'Check the details of your reservation before pickup.' : 'راجع تفاصيل الحجز قبل الاستلام.'}</p></div>
        <div className="reference-pickup-questions">{questions.map(question => <details key={question[1]}>
            <summary>{question[index]}</summary><p>{question[index + 2]}</p>
        </details>)}</div>
    </section>;
}

