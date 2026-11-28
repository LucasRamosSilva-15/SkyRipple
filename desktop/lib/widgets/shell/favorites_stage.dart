import 'package:material_ui/material_ui.dart';
import '../../models/chat_models.dart';
import '../../theme/skyripple_theme.dart';

class FavoritesStage extends StatelessWidget {
  const FavoritesStage({
    super.key,
    required this.favorites,
    required this.onOpenFavorite,
    required this.onRemoveFavorite,
  });

  final List<FavoriteItem> favorites;
  final ValueChanged<FavoriteItem> onOpenFavorite;
  final ValueChanged<FavoriteItem> onRemoveFavorite;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Container(
      color: theme.stageBackground,
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.star_rounded, color: theme.awayAmber, size: 24),
              const SizedBox(width: 10),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Favoritos',
                    style: TextStyle(
                      color: theme.textPrimary,
                      fontSize: 20,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  Text(
                    '${favorites.length} itens salvos',
                    style: TextStyle(color: theme.textMuted, fontSize: 12),
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 20),
          Expanded(
            child: favorites.isEmpty
                ? Center(
                    child: Text(
                      'Nenhum favorito salvo ainda.',
                      style: TextStyle(color: theme.textMuted, fontSize: 13.5),
                    ),
                  )
                : GridView.builder(
                    gridDelegate:
                        const SliverGridDelegateWithMaxCrossAxisExtent(
                      maxCrossAxisExtent: 340,
                      mainAxisExtent: 92,
                      crossAxisSpacing: 14,
                      mainAxisSpacing: 14,
                    ),
                    itemCount: favorites.length,
                    itemBuilder: (context, index) {
                      final fav = favorites[index];
                      return InkWell(
                        onTap: () => onOpenFavorite(fav),
                        borderRadius: BorderRadius.circular(14),
                        child: Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: theme.panelSurface,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: theme.borderSubtle),
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Text(
                                      fav.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        color: theme.textPrimary,
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      fav.subtitle,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        color: theme.textMuted,
                                        fontSize: 12,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              IconButton(
                                onPressed: () => onRemoveFavorite(fav),
                                icon: Icon(
                                  Icons.star_rounded,
                                  color: theme.awayAmber,
                                  size: 20,
                                ),
                                tooltip: 'Remover favorito',
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
