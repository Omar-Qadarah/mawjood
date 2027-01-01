import { useDirectoryPhoto } from './directoryNetwork';
import { Favorite } from './Favorites';

export default function CardMedia({ priority, favorite, link, children, badge }) {
    const [photoRef, showPhoto] = useDirectoryPhoto(priority);
    return <>
        <Favorite {...favorite} />
        {link}
        <div className="directory-photo capture-media" ref={photoRef}>
            {showPhoto && children}
            {badge}
        </div>
    </>;
}
