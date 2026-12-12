const paths = [
    <path key="pin" d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />,
    <path key="phone" d="M22 17v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.7 3.1a2 2 0 0 1-.5 2.1L8 10.2a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5l3.1.7A2 2 0 0 1 22 17Z" />,
    <path key="package" d="M7.5 4.3 16.5 9.5 M3.3 7 12 12l8.7-5 M12 22V12 M21 11V7l-9-5-9 5v10l9 5 3-1.7 M16 17l2 2 4-4" />,
];

export default function PharmacyPartnerBenefits({ text, signup }) {
    return <section className="partner-benefits" aria-labelledby="partner-benefits-title">
        <div className="partner-benefits-intro">
            <h2 id="partner-benefits-title">{text.benefitsTitle}</h2>
            <p>{text.benefitsLead}</p>
        </div>
        <ul>{text.benefits.map(([title, detail], index) => <li key={title}>
            <span className="partner-benefit-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    {paths[index]}
                </svg>
            </span>
            <div><h3>{title}</h3><p>{detail}</p></div>
        </li>)}</ul>
        <div className="partner-benefits-actions">
            <a className="partner-button" href={signup}>{text.registerYourPharmacy}</a>
        </div>
    </section>;
}
