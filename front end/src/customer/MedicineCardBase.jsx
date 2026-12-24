import { Favorite } from './Favorites';
import CardMedia from './CardMedia';

export default function MedicineCardBase({ inventory = false, featured, media, favorite, priority, children }) {
    const card = inventory ? 'pharmacy-inventory-card' : 'directory-card';
    return <article className={card} data-featured={featured || undefined}>
        {inventory ? media : <CardMedia priority={priority} favorite={favorite}>{media}</CardMedia>}
        <div className={card + '-body'}>
            {inventory && <Favorite {...favorite} />}
            {children}
        </div>
    </article>;
}
