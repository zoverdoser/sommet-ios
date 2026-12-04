#import <React/RCTViewManager.h>

@interface SommetPullDownControl : UIButton
@property (nonatomic, copy) NSArray<NSDictionary *> *choices;
@property (nonatomic, strong) id selectedValue;
@property (nonatomic, copy) NSString *menuTitle;
@property (nonatomic) BOOL compact;
@property (nonatomic, copy) RCTDirectEventBlock onChoiceSelect;
- (void)setControlTitle:(NSString *)title;
- (void)setControlColor:(UIColor *)color;
@end

@implementation SommetPullDownControl

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    UIButtonConfiguration *config = UIButtonConfiguration.plainButtonConfiguration;
    config.titleLineBreakMode = NSLineBreakByTruncatingTail;
    self.configuration = config;
    [self setCompact:NO];
    self.showsMenuAsPrimaryAction = YES;
    self.isAccessibilityElement = YES;
    if (@available(iOS 16.0, *)) {
      self.preferredMenuElementOrder = UIContextMenuConfigurationElementOrderFixed;
    }
  }
  return self;
}

- (void)setControlTitle:(NSString *)title
{
  UIButtonConfiguration *config = self.configuration;
  config.title = self.compact ? nil : title;
  self.configuration = config;
  self.accessibilityLabel = title;
}

- (void)setCompact:(BOOL)compact
{
  _compact = compact;
  UIButtonConfiguration *config = self.configuration;
  UIImageSymbolConfiguration *symbol = [UIImageSymbolConfiguration configurationWithPointSize:compact ? 18 : 12
                                                                                weight:UIImageSymbolWeightSemibold];
  config.image = [UIImage systemImageNamed:compact ? @"ellipsis" : @"chevron.down" withConfiguration:symbol];
  config.title = compact ? nil : self.accessibilityLabel;
  config.imagePlacement = NSDirectionalRectEdgeTrailing;
  config.imagePadding = compact ? 0 : 6;
  config.contentInsets = compact ? NSDirectionalEdgeInsetsZero : NSDirectionalEdgeInsetsMake(0, 12, 0, 10);
  self.contentHorizontalAlignment = compact ? UIControlContentHorizontalAlignmentCenter
                                            : UIControlContentHorizontalAlignmentFill;
  self.configuration = config;
}

- (void)setControlColor:(UIColor *)color
{
  UIButtonConfiguration *config = self.configuration;
  config.baseForegroundColor = color;
  self.configuration = config;
}

- (void)setChoices:(NSArray<NSDictionary *> *)choices
{
  _choices = [choices copy];
  [self rebuildChoicesMenu];
}

- (void)setSelectedValue:(id)selectedValue
{
  _selectedValue = selectedValue;
  [self rebuildChoicesMenu];
}

- (void)setMenuTitle:(NSString *)menuTitle
{
  _menuTitle = [menuTitle copy];
  [self rebuildChoicesMenu];
}

- (void)rebuildChoicesMenu
{
  NSMutableArray<UIAction *> *actions = [NSMutableArray new];
  __weak SommetPullDownControl *weakSelf = self;
  for (NSDictionary *choice in self.choices) {
    NSString *title = [RCTConvert NSString:choice[@"label"]];
    id value = choice[@"value"];
    if (!title || (![value isKindOfClass:NSString.class] && ![value isKindOfClass:NSNumber.class])) continue;

    UIAction *action = [UIAction actionWithTitle:title image:nil identifier:nil handler:^(__unused UIAction *action) {
      SommetPullDownControl *button = weakSelf;
      if (button.enabled && button.onChoiceSelect) {
        button.onChoiceSelect(@{ @"value": value });
      }
    }];
    UIMenuElementAttributes attributes = 0;
    if ([RCTConvert BOOL:choice[@"disabled"]]) attributes |= UIMenuElementAttributesDisabled;
    if ([RCTConvert BOOL:choice[@"destructive"]]) attributes |= UIMenuElementAttributesDestructive;
    action.attributes = attributes;
    action.state = [value isEqual:self.selectedValue] ? UIMenuElementStateOn : UIMenuElementStateOff;
    [actions addObject:action];
  }
  self.menu = actions.count > 0 ? [UIMenu menuWithTitle:self.menuTitle ?: @"" children:actions] : nil;
}

@end

@interface SommetPullDownButtonManager : RCTViewManager
@end

@implementation SommetPullDownButtonManager

RCT_EXPORT_MODULE(SommetPullDownButton)

- (UIView *)view
{
  return [[SommetPullDownControl alloc] initWithFrame:CGRectZero];
}

RCT_EXPORT_VIEW_PROPERTY(choices, NSArray)
RCT_EXPORT_VIEW_PROPERTY(selectedValue, id)
RCT_EXPORT_VIEW_PROPERTY(menuTitle, NSString)
RCT_EXPORT_VIEW_PROPERTY(compact, BOOL)
RCT_EXPORT_VIEW_PROPERTY(enabled, BOOL)
RCT_EXPORT_VIEW_PROPERTY(onChoiceSelect, RCTDirectEventBlock)

RCT_CUSTOM_VIEW_PROPERTY(label, NSString, SommetPullDownControl)
{
  [view setControlTitle:[RCTConvert NSString:json]];
}

RCT_CUSTOM_VIEW_PROPERTY(foregroundColor, UIColor, SommetPullDownControl)
{
  [view setControlColor:[RCTConvert UIColor:json]];
}

RCT_CUSTOM_VIEW_PROPERTY(darkAppearance, BOOL, SommetPullDownControl)
{
  view.overrideUserInterfaceStyle = json
      ? ([RCTConvert BOOL:json] ? UIUserInterfaceStyleDark : UIUserInterfaceStyleLight)
      : UIUserInterfaceStyleUnspecified;
}

@end
